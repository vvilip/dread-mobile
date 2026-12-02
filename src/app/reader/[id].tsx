import * as Device from 'expo-device';
import * as Haptics from 'expo-haptics';
import { useKeepAwake } from 'expo-keep-awake';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  FadeIn,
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
import { ProgressBar } from '../../components/ProgressBar';
import { EpubView, type EpubViewHandle } from '../../components/reader/EpubView';
import { FinishCard } from '../../components/reader/FinishCard';
import { PdfView, type PdfViewHandle } from '../../components/reader/PdfView';
import { Scrubber } from '../../components/Scrubber';
import { createLiveSeeker } from '../../lib/liveSeek';
import { Sheet } from '../../components/Sheet';
import { Button, Segmented } from '../../components/ui';
import type { Book, Progress } from '../../lib/api/types';
import { downloadBook, isDownloaded, localFile } from '../../lib/downloads';
import { positionLabel } from '../../lib/labels';
import { describeLocator, parseLocator, pdfLocator } from '../../lib/sync/locator';
import { buildProgress } from '../../lib/sync/payload';
import { useApp } from '../../state/app';
import { useToast } from '../../state/toast';
import { dark, duration, fonts, radius, spring, type ReaderThemeName } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';

type Phase =
  | { kind: 'preparing'; download: number | null }
  | { kind: 'ready'; uri: string; initial: Progress | null }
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

const newer = (a: Progress | null, b: Progress | null) => {
  if (!a) return b;
  if (!b) return a;
  return Date.parse(a.updatedAt) >= Date.parse(b.updatedAt) ? a : b;
};

function initialPdfPosition(initial: Progress | null): { page: number; offset: number } {
  const parsed = initial ? parseLocator(initial.locator) : null;
  return parsed?.kind === 'page'
    ? { page: parsed.page, offset: parsed.offset }
    : { page: 1, offset: 0 };
}

async function serverProgress(fetcher: () => Promise<Progress | null>): Promise<Progress | null> {
  const timeout = new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000));
  return Promise.race([fetcher().catch(() => null), timeout]);
}

export default function ReaderScreen() {
  useKeepAwake();
  const { id } = useLocalSearchParams<{ id: string }>();
  const app = useApp();
  const book = app.books.find((b) => b.id === id);

  if (!book) {
    return <Missing />;
  }
  return <ReaderFor book={book} />;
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

function ReaderFor({ book }: { book: Book }) {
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
  const [detailsOpen, setDetailsOpen] = useState(false);
  const [finishDismissed, setFinishDismissed] = useState(book.status === 'DONE');
  const [preview, setPreview] = useState<number | null>(null);
  const [pageCount, setPageCount] = useState(0);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const chromeVisible = useRef(true);
  const [chromeShown, setChromeShown] = useState(true);
  const chrome = useSharedValue(1);
  const pdfRef = useRef<PdfViewHandle>(null);
  const jumpPending = useRef(false);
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
        if (cancelled) return;
        if (initial) {
          lastLocator.current = initial.locator;
          setPosition(positionFrom(initial, book.pageCount));
        }
        setPhase({ kind: 'ready', uri, initial });
      } catch (e) {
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

  const onEpubLocation = useCallback(
    (cfi: string, percentage: number, pages: { page: number; totalPages: number } | null) => {
      if (lastLocator.current !== null && lastLocator.current !== cfi) {
        void Haptics.selectionAsync();
      }
      setPosition({
        fraction: percentage,
        page: pages?.page ?? null,
        totalPages: pages?.totalPages ?? null,
      });
      report(cfi, percentage, pages?.page ?? null, pages?.totalPages ?? null);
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
              initialPage={initialPdfPosition(phase.initial).page}
              initialOffset={initialPdfPosition(phase.initial).offset}
              palette={palette}
              onPage={onPdfPage}
              onTap={toggleChrome}
              onError={(message) => setPhase({ kind: 'error', message })}
            />
          ) : (
            <EpubView
              ref={epubRef}
              uri={phase.uri}
              initialCfi={
                phase.initial && parseLocator(phase.initial.locator)?.kind === 'cfi'
                  ? phase.initial.locator
                  : undefined
              }
              palette={palette}
              fontSize={epubFontSize}
              onLocation={onEpubLocation}
              onTap={toggleChrome}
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

      <BookDetails book={detailsOpen ? book : null} onClose={() => setDetailsOpen(false)} />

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
    paddingHorizontal: 22,
    paddingTop: 6,
  },
  bottomRow: { flexDirection: 'row', justifyContent: 'center' },
  positionText: { fontFamily: fonts.uiMedium, fontSize: 12 },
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
