import * as Clipboard from 'expo-clipboard';
import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '../../components/BookCover';
import { BookDetails } from '../../components/BookDetails';
import { Icon } from '../../components/Icon';
import { PressableScale } from '../../components/PressableScale';
import { QuoteSheet } from '../../components/QuoteSheet';
import { ProgressBar } from '../../components/ProgressBar';
import { EpubView, type EpubViewHandle } from '../../components/reader/EpubView';
import { FinishCard } from '../../components/reader/FinishCard';
import { PdfView, type PdfSelection, type PdfViewHandle } from '../../components/reader/PdfView';
import { Scrubber } from '../../components/Scrubber';
import { edgeControlInset } from '../../lib/edges';
import { createLiveSeeker } from '../../lib/liveSeek';
import { Sheet } from '../../components/Sheet';
import { Button, Segmented } from '../../components/ui';
import { NetworkError } from '../../lib/api/client';
import type { ApiClient } from '../../lib/api/client';
import type { Book, Progress, Quote } from '../../lib/api/types';
import {
  downloadBook,
  isDownloaded,
  localFile,
  savedEpubLocations,
  saveEpubLocations,
} from '../../lib/downloads';
import { locationsList, settleEpubPosition } from '../../lib/epubPosition';
import { positionLabel } from '../../lib/labels';
import { formatPdfAnchor, parseQuoteAnchor, type QuoteAnchor } from '../../lib/quoteAnchor';
import { epubHighlights, newQuote, pdfHighlights, withoutQuote, withQuote } from '../../lib/quotes';
import { errorMessage } from '../../lib/social';
import { describeLocator, parseLocator, pdfLocator } from '../../lib/sync/locator';
import { buildProgress } from '../../lib/sync/payload';
import { useApp } from '../../state/app';
import { useToast } from '../../state/toast';
import { dark, duration, fonts, radius, spring, type ReaderThemeName } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';

type Phase =
  | { kind: 'preparing'; download: number | null }
  | { kind: 'ready'; uri: string; initial: Progress | null; locations: string[] | null }
  | { kind: 'error'; message: string };

const deviceName = Device.modelName ?? Device.deviceName ?? 'Phone';

type Position = { fraction: number; page: number | null; totalPages: number | null };

function positionFrom(progress: Progress | null, fallbackTotal: number | null): Position {
  const parsed = progress ? parseLocator(progress.locator) : null;
  return {
    fraction: progress?.percentage ?? 0,
    page: progress?.page ?? (parsed?.kind === 'page' ? parsed.page : null),
    totalPages: progress?.totalPages ?? fallbackTotal,
  };
}

async function epubLocations(book: Book, api: ApiClient | null): Promise<string[] | null> {
  const local = await savedEpubLocations(book).catch(() => null);
  if (local) return local;
  const shared = locationsList(api ? await api.getLocations(book.id).catch(() => null) : null);
  if (shared) await saveEpubLocations(book, shared).catch(() => undefined);
  return shared;
}

const newer = (a: Progress | null, b: Progress | null) => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a.updatedAt) >= Date.parse(b.updatedAt) ? a : b;
};

function initialPdfPosition(
  initial: Progress | null,
  target: QuoteAnchor | null,
): { page: number; offset: number } {
  if (target?.kind === 'pdf') return { page: target.page, offset: 0 };
  const parsed = initial ? parseLocator(initial.locator) : null;
  return parsed?.kind === 'page'
    ? { page: parsed.page, offset: parsed.offset }
    : { page: 1, offset: 0 };
}

function initialEpubCfi(initial: Progress | null, target: QuoteAnchor | null): string | undefined {
  if (target?.kind === 'epub') return target.cfi;
  return initial && parseLocator(initial.locator)?.kind === 'cfi' ? initial.locator : undefined;
}

function saveFailure(e: unknown, online: boolean): string {
  return !online || e instanceof NetworkError
    ? 'Offline – quote not saved'
    : `Quote not saved: ${errorMessage(e)}`;
}

async function serverProgress(fetcher: () => Promise<Progress | null>): Promise<Progress | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
  return Promise.race([fetcher().catch(() => null), timeout]);
}

export default function ReaderScreen() {
  useKeepAwake();
  const { id, anchor } = useLocalSearchParams<{ id: string; anchor?: string }>();
  const app = useApp();
  const book = app.books.find((b) => b.id === id);
  const target = useMemo(() => (anchor ? parseQuoteAnchor(anchor) : null), [anchor]);

  if (!book) {
    return <Missing />;
  }
  return <ReaderFor key={anchor ?? ''} book={book} target={target} />;
}

function Missing() {
  const { palette } = useTheme();
  return (
    <View style={[styles.center, { backgroundColor: palette.bg }]}>
      <Text style={[styles.errorTitle, { color: palette.ink }]}>Book not found</Text>
      <Button label="Back to library" variant="ghost" onPress={() => router.back()} />
    </View>
  );
}

function ReaderFor({ book, target }: { book: Book; target: QuoteAnchor | null }) {
  const app = useApp();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();
  const {
    readerPalette: palette,
    readerTheme,
    setReaderTheme,
    epubFontSize,
    setEpubFontSize,
  } = useTheme();

  const [phase, setPhase] = useState<Phase>({ kind: 'preparing', download: null });
  const [position, setPosition] = useState<Position>(() =>
    positionFrom(book.progress, book.pageCount),
  );
  const positionRef = useRef(position);
  useEffect(() => {
    positionRef.current = position;
  }, [position]);
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [finishDismissed, setFinishDismissed] = useState(book.status === 'DONE');
  const [preview, setPreview] = useState<number | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const chromeVisible = useRef(true);
  const [chromeShown, setChromeShown] = useState(true);
  const chrome = useSharedValue(1);
  const pdfRef = useRef<PdfViewHandle>(null);
  const jumpPending = useRef(target !== null);
  const [quotes, setQuotes] = useState<Quote[]>([]);
  const [openQuote, setOpenQuote] = useState<Quote | null>(null);
  const [pdfSelection, setPdfSelection] = useState<PdfSelection | null>(null);
  const [epubSelecting, setEpubSelecting] = useState(false);
  const [savingQuote, setSavingQuote] = useState(false);
  const epubRef = useRef<EpubViewHandle>(null);
  const lastLocator = useRef<string | null>(book.progress?.locator ?? null);

  useEffect(() => {
    let cancelled = false;
    const api = app.api;
    (async () => {
      try {
        const remote = api ? await serverProgress(() => api.getProgress(book.id)) : null;
        const initial = newer(book.progress, remote);
        let uri: string;
        if (isDownloaded(book)) {
          uri = localFile(book).uri;
        } else {
          if (!api) throw new Error('Not signed in');
          setPhase({ kind: 'preparing', download: 0 });
          const file = await downloadBook(book, api, (download) => {
            if (!cancelled) setPhase({ kind: 'preparing', download });
          });
          app.markDownloaded(book);
          uri = file.uri;
        }
        const locations = book.format === 'EPUB' ? await epubLocations(book, api) : null;
        if (cancelled) return;
        if (initial) {
          lastLocator.current = initial.locator;
          setPosition(positionFrom(initial, book.pageCount));
        }
        setPhase({ kind: 'ready', uri, initial, locations });
      } catch (e) {
        if (book.owner) void app.refresh();
        if (!cancelled) {
          setPhase({
            kind: 'error',
            message: app.online
              ? e instanceof Error
                ? e.message
                : 'Download failed'
              : 'You are offline and this book is not downloaded yet.',
          });
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [book.id]);

  useEffect(() => {
    const api = app.api;
    if (!api) return;
    let cancelled = false;
    api
      .listQuotes(book.id)
      .then((loaded) => {
        if (!cancelled) setQuotes(loaded);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [app.api, book.id]);

  const pdfMarks = useMemo(() => pdfHighlights(quotes), [quotes]);
  const epubMarks = useMemo(() => epubHighlights(quotes), [quotes]);

  const saveQuote = useCallback(
    async (anchor: string, text: string, page: number | null, percentage: number | null) => {
      const api = app.api;
      if (!api) return false;
      setSavingQuote(true);
      try {
        const saved = await api.createQuote(
          newQuote({ bookId: book.id, text, anchor, page, percentage }),
        );
        setQuotes((current) => withQuote(current, saved));
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast('Quote saved', 'success');
        return true;
      } catch (e) {
        toast(saveFailure(e, app.online), 'error');
        return false;
      } finally {
        setSavingQuote(false);
      }
    },
    [app.api, app.online, book.id, toast],
  );

  const quoteById = useCallback(
    (quoteId: string) => {
      const quote = quotes.find((q) => q.id === quoteId);
      if (quote) setOpenQuote(quote);
    },
    [quotes],
  );

  const copyText = useCallback(
    (text: string) => {
      void Clipboard.setStringAsync(text).then(() => toast('Copied'));
    },
    [toast],
  );

  const jumpTo = useCallback((progress: Progress) => {
    const parsed = parseLocator(progress.locator);
    if (!parsed) return;
    lastLocator.current = progress.locator;
    if (parsed.kind === 'page') pdfRef.current?.goToPage(parsed.page, parsed.offset);
    else epubRef.current?.goToLocation(parsed.cfi);
    setPosition((current) => {
      const next = positionFrom(progress, current.totalPages);
      return { ...next, totalPages: next.totalPages ?? current.totalPages };
    });
  }, []);

  useEffect(
    () =>
      app.onConflict(book.id, (progress) => {
        jumpTo(progress);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        toast(`Synced from ${progress.device ?? 'another device'} – ${describeLocator(progress)}`);
      }),
    [app, book.id, jumpTo, toast],
  );

  const report = useCallback(
    (locator: string, percentage: number, page: number | null, totalPages: number | null) => {
      if (locator === lastLocator.current) return;
      lastLocator.current = locator;
      const jumped = jumpPending.current;
      jumpPending.current = false;
      app.reportProgress(
        book.id,
        buildProgress({ locator, percentage, page, totalPages, device: deviceName, jumped }),
      );
    },
    [app, book.id],
  );

  const toggleChrome = useCallback(() => {
    chromeVisible.current = !chromeVisible.current;
    setChromeShown(chromeVisible.current);
    chrome.set(
      reduceMotion
        ? withTiming(chromeVisible.current ? 1 : 0, { duration: duration.fast })
        : withSpring(chromeVisible.current ? 1 : 0, spring),
    );
  }, [chrome, reduceMotion]);

  useEffect(() => {
    if (phase.kind !== 'ready') return;
    const timer = setTimeout(() => {
      if (chromeVisible.current) toggleChrome();
    }, 2200);
    return () => clearTimeout(timer);
  }, [phase.kind, toggleChrome]);

  const topStyle = useAnimatedStyle(() => ({
    opacity: chrome.value,
    transform: [{ translateY: (1 - chrome.value) * -24 }],
  }));
  const bottomStyle = useAnimatedStyle(() => ({
    opacity: chrome.value,
    transform: [{ translateY: (1 - chrome.value) * 24 }],
  }));

  const lastPdfPage = useRef<number | null>(null);
  const onPdfPage = useCallback(
    (page: number, total: number, offset: number) => {
      setPageCount(total);
      if (lastPdfPage.current !== null && lastPdfPage.current !== page) {
        void Haptics.selectionAsync();
      }
      lastPdfPage.current = page;
      const fraction = total > 1 ? Math.min(1, (page - 1 + offset) / (total - 1)) : 1;
      setPosition({ fraction, page, totalPages: total });
      report(pdfLocator(page, offset), fraction, page, total);
    },
    [report],
  );

  const saveEpubQuote = useCallback(
    (cfiRange: string, text: string) =>
      void saveQuote(cfiRange, text, position.page, position.fraction),
    [saveQuote, position.page, position.fraction],
  );

  const savePdfQuote = useCallback(async () => {
    if (!pdfSelection) return;
    const { page, start, end, text } = pdfSelection;
    const fraction = pageCount > 1 ? (page - 1) / (pageCount - 1) : null;
    if (await saveQuote(formatPdfAnchor({ page, start, end }), text, page, fraction)) {
      pdfRef.current?.clearSelection();
      setPdfSelection(null);
    }
  }, [pdfSelection, pageCount, saveQuote]);

  const onEpubLocation = useCallback(
    (
      cfi: string,
      percentage: number | null,
      pages: { page: number; totalPages: number } | null,
    ) => {
      if (lastLocator.current !== null && lastLocator.current !== cfi) {
        void Haptics.selectionAsync();
      }
      const settled = settleEpubPosition({ percentage, pages }, positionRef.current);
      setPosition(settled);
      report(cfi, settled.fraction, settled.page, settled.totalPages);
    },
    [report],
  );

  const pdfSeeker = useMemo(() => createLiveSeeker<number>({ minIntervalMs: 60 }), []);
  const epubSeeker = useMemo(
    () =>
      createLiveSeeker<number>({
        minIntervalMs: 300,
        same: (a, b) => Math.abs(a - b) < 0.002,
      }),
    [],
  );

  const seek = useCallback(
    (fraction: number, live: boolean) => {
      jumpPending.current = true;
      if (book.format === 'PDF') {
        if (pageCount <= 0) return;
        const page = Math.round(fraction * (pageCount - 1)) + 1;
        if (!live || pdfSeeker.offer(page, Date.now())) pdfRef.current?.goToPage(page);
        if (!live) pdfSeeker.reset();
      } else {
        if (!live || epubSeeker.offer(fraction, Date.now()))
          epubRef.current?.goToFraction(fraction);
        if (!live) epubSeeker.reset();
      }
    },
    [book.format, pageCount, pdfSeeker, epubSeeker],
  );

  const previewScrub = useCallback(
    (fraction: number | null) => {
      setPreview(fraction);
      if (fraction !== null) seek(fraction, true);
    },
    [seek],
  );

  const commitScrub = useCallback((fraction: number) => seek(fraction, false), [seek]);

  const previewTotal = book.format === 'PDF' && pageCount > 0 ? pageCount : position.totalPages;
  const previewLabel =
    preview === null
      ? positionLabel({
          page: position.page,
          totalPages: position.totalPages,
          percentage: position.fraction,
        })
      : positionLabel({
          page: previewTotal ? Math.round(preview * (previewTotal - 1)) + 1 : null,
          totalPages: previewTotal,
          percentage: preview,
        });
  const showFinish =
    phase.kind === 'ready' &&
    !finishDismissed &&
    book.status !== 'DONE' &&
    position.fraction >= 0.99;

  const coverWidth = Math.min(200, width * 0.5);
  const isDarkReader = palette.bg === dark.bg;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <StatusBar style={isDarkReader ? 'light' : 'dark'} hidden={phase.kind === 'ready'} animated />

      {phase.kind === 'ready' ? (
        <Animated.View entering={FadeIn.duration(duration.slow)} style={styles.root}>
          {book.format === 'PDF' ? (
            <PdfView
              ref={pdfRef}
              uri={phase.uri}
              initialPage={initialPdfPosition(phase.initial, target).page}
              initialOffset={initialPdfPosition(phase.initial, target).offset}
              palette={palette}
              highlights={pdfMarks}
              onPage={onPdfPage}
              onTap={toggleChrome}
              onSelection={setPdfSelection}
              onHighlightTap={quoteById}
              onError={(message) => setPhase({ kind: 'error', message })}
            />
          ) : (
            <EpubView
              ref={epubRef}
              uri={phase.uri}
              initialCfi={initialEpubCfi(phase.initial, target)}
              initialLocations={phase.locations}
              onLocationsReady={(locations) => {
                void saveEpubLocations(book, locations).catch(() => undefined);
                void app.api?.putLocations(book.id, locations).catch(() => undefined);
              }}
              palette={palette}
              fontSize={epubFontSize}
              highlights={epubMarks}
              onSaveQuote={saveEpubQuote}
              onCopy={copyText}
              onHighlightPress={quoteById}
              onLocation={onEpubLocation}
              onTap={toggleChrome}
              onSelecting={setEpubSelecting}
              onError={(message) => setPhase({ kind: 'error', message })}
            />
          )}
        </Animated.View>
      ) : phase.kind === 'preparing' ? (
        <View style={styles.center}>
          <Animated.View
            entering={
              reduceMotion
                ? undefined
                : ZoomIn.springify().stiffness(spring.stiffness).damping(spring.damping)
            }
            style={styles.loadingCover}
          >
            <BookCover book={book} width={coverWidth} />
          </Animated.View>
          <View style={[styles.loadingInfo, { width: coverWidth }]}>
            {phase.download !== null ? (
              <>
                <ProgressBar
                  value={phase.download}
                  color={palette.accent}
                  track={palette.line}
                  height={4}
                />
                <Text style={[styles.loadingText, { color: palette.muted }]}>
                  Downloading for offline reading · {Math.round(phase.download * 100)}%
                </Text>
              </>
            ) : (
              <Text style={[styles.loadingText, { color: palette.muted }]}>Opening…</Text>
            )}
          </View>
        </View>
      ) : (
        <View style={styles.center}>
          <Icon name="alert-circle" size={28} color={palette.accent} />
          <Text style={[styles.errorTitle, { color: palette.ink }]}>Can’t open this book</Text>
          <Text style={[styles.loadingText, { color: palette.muted }]}>{phase.message}</Text>
          <Button label="Back to library" variant="ghost" onPress={() => router.back()} />
        </View>
      )}

      <Animated.View
        pointerEvents={phase.kind !== 'ready' || chromeShown ? 'box-none' : 'none'}
        style={[
          styles.topBar,
          { paddingTop: insets.top + 6, backgroundColor: palette.bg },
          topStyle,
        ]}
      >
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityLabel="Back to library"
          style={[styles.roundButton, { backgroundColor: palette.surface }]}
        >
          <Icon name="chevron-left" size={22} color={palette.ink} />
        </Pressable>
        <View style={styles.titleBox}>
          <Text numberOfLines={1} style={[styles.bookTitle, { color: palette.ink }]}>
            {book.title}
          </Text>
          {book.author ? (
            <Text numberOfLines={1} style={[styles.bookAuthor, { color: palette.muted }]}>
              {book.author}
            </Text>
          ) : null}
        </View>
        <Pressable
          onPress={() => setDetailsOpen(true)}
          hitSlop={8}
          accessibilityLabel="Book details"
          style={[styles.roundButton, { backgroundColor: palette.surface }]}
        >
          <Icon name="info" size={19} color={palette.ink} />
        </Pressable>
        <Pressable
          onPress={() => setSettingsOpen(true)}
          hitSlop={12}
          accessibilityLabel="Reading settings"
          style={[styles.roundButton, { backgroundColor: palette.surface }]}
        >
          <Text style={[styles.aa, { color: palette.ink }]}>Aa</Text>
        </Pressable>
      </Animated.View>

      {phase.kind === 'ready' ? (
        <Animated.View
          pointerEvents={chromeShown ? 'auto' : 'none'}
          style={[
            styles.bottomBar,
            { paddingBottom: insets.bottom + 10, backgroundColor: palette.bg },
            bottomStyle,
          ]}
        >
          <Scrubber
            value={position.fraction}
            color={palette.accent}
            track={palette.line}
            onPreview={previewScrub}
            onCommit={commitScrub}
          />
          <View style={styles.bottomRow}>
            <Text style={[styles.positionText, { color: palette.ink }]}>{previewLabel}</Text>
          </View>
        </Animated.View>
      ) : null}

      {showFinish ? (
        <FinishCard
          palette={palette}
          bottom={insets.bottom + (chromeShown ? 96 : 24)}
          onFinish={() => void app.changeStatus(book, 'DONE')}
          onDismiss={() => setFinishDismissed(true)}
        />
      ) : null}

      {pdfSelection ? (
        <Animated.View
          entering={FadeIn.duration(duration.fast)}
          exiting={FadeOut.duration(duration.fast)}
          style={[styles.saveQuote, { bottom: insets.bottom + (chromeShown ? 96 : 24) }]}
        >
          <PressableScale
            onPress={() => void savePdfQuote()}
            disabled={savingQuote}
            accessibilityRole="button"
            accessibilityLabel="Save quote"
            style={[styles.saveQuoteButton, { backgroundColor: palette.ink }]}
          >
            <Icon name="bookmark" size={16} color={palette.bg} />
            <Text style={[styles.saveQuoteText, { color: palette.bg }]}>
              {savingQuote ? 'Saving…' : 'Save quote'}
            </Text>
          </PressableScale>
        </Animated.View>
      ) : null}

      {epubSelecting ? (
        <Animated.View
          entering={FadeIn.duration(duration.fast)}
          exiting={FadeOut.duration(duration.fast)}
          style={[
            styles.saveQuote,
            styles.selectionBar,
            { bottom: insets.bottom + (chromeShown ? 96 : 24) },
          ]}
        >
          <PressableScale
            onPress={() => epubRef.current?.takeSelection('copy')}
            accessibilityRole="button"
            accessibilityLabel="Copy"
            style={[styles.saveQuoteButton, { backgroundColor: palette.ink }]}
          >
            <Icon name="copy" size={16} color={palette.bg} />
            <Text style={[styles.saveQuoteText, { color: palette.bg }]}>Copy</Text>
          </PressableScale>
          <PressableScale
            onPress={() => epubRef.current?.takeSelection('quote')}
            disabled={savingQuote}
            accessibilityRole="button"
            accessibilityLabel="Save quote"
            style={[styles.saveQuoteButton, { backgroundColor: palette.ink }]}
          >
            <Icon name="bookmark" size={16} color={palette.bg} />
            <Text style={[styles.saveQuoteText, { color: palette.bg }]}>
              {savingQuote ? 'Saving…' : 'Save quote'}
            </Text>
          </PressableScale>
        </Animated.View>
      ) : null}

      <BookDetails book={detailsOpen ? book : null} onClose={() => setDetailsOpen(false)} />

      <QuoteSheet
        quote={openQuote}
        onClose={() => setOpenQuote(null)}
        onChange={(quote) => {
          setQuotes((current) => withQuote(current, quote));
          setOpenQuote(quote);
        }}
        onDelete={(quoteId) => setQuotes((current) => withoutQuote(current, quoteId))}
      />

      <Sheet visible={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <View style={styles.sheet}>
          <Text style={[styles.sheetTitle, { color: palette.ink }]}>Reading</Text>
          <Text style={[styles.section, { color: palette.muted }]}>THEME</Text>
          <Segmented<ReaderThemeName>
            options={[
              { value: 'system', label: 'Auto' },
              { value: 'light', label: 'Light' },
              { value: 'sepia', label: 'Sepia' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={readerTheme}
            onChange={setReaderTheme}
          />
          {book.format === 'EPUB' ? (
            <>
              <Text style={[styles.section, { color: palette.muted }]}>TEXT SIZE</Text>
              <View style={styles.fontRow}>
                <Pressable
                  onPress={() => setEpubFontSize(epubFontSize - 10)}
                  accessibilityLabel="Smaller text"
                  style={[styles.fontButton, { borderColor: palette.line }]}
                >
                  <Text style={[styles.fontSmall, { color: palette.ink }]}>A</Text>
                </Pressable>
                <Text style={[styles.fontValue, { color: palette.ink }]}>{epubFontSize}%</Text>
                <Pressable
                  onPress={() => setEpubFontSize(epubFontSize + 10)}
                  accessibilityLabel="Larger text"
                  style={[styles.fontButton, { borderColor: palette.line }]}
                >
                  <Text style={[styles.fontLarge, { color: palette.ink }]}>A</Text>
                </Pressable>
              </View>
            </>
          ) : null}
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 14, padding: 32 },
  loadingCover: {
    shadowColor: '#1C1A17',
    shadowOpacity: 0.25,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 14 },
    elevation: 10,
  },
  loadingInfo: { gap: 10, marginTop: 18 },
  loadingText: { fontFamily: fonts.ui, fontSize: 13, textAlign: 'center' },
  errorTitle: { fontFamily: fonts.display, fontSize: 22 },
  topBar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  roundButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  titleBox: { flex: 1, alignItems: 'center' },
  bookTitle: { fontFamily: fonts.uiBold, fontSize: 15 },
  bookAuthor: { fontFamily: fonts.ui, fontSize: 12 },
  aa: { fontFamily: fonts.display, fontSize: 16 },
  bottomBar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: edgeControlInset,
    paddingTop: 6,
  },
  bottomRow: { flexDirection: 'row', justifyContent: 'center' },
  positionText: { fontFamily: fonts.uiMedium, fontSize: 12 },
  saveQuote: { position: 'absolute', alignSelf: 'center' },
  selectionBar: { flexDirection: 'row', gap: 10 },
  saveQuoteButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 44,
    paddingHorizontal: 18,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  saveQuoteText: { fontFamily: fonts.uiBold, fontSize: 14 },
  sheet: { gap: 14 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 22 },
  section: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 1.2 },
  fontRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fontButton: {
    width: 64,
    height: 48,
    borderRadius: radius.card,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fontSmall: { fontFamily: fonts.display, fontSize: 15 },
  fontLarge: { fontFamily: fonts.display, fontSize: 24 },
  fontValue: { fontFamily: fonts.uiBold, fontSize: 15 },
});
