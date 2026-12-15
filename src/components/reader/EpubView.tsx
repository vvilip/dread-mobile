import {
  Reader,
  ReaderProvider,
  useReader,
  type Annotation,
  type Location,
  type Theme,
} from '@epubjs-react-native/core';
import { useFileSystem } from '@epubjs-react-native/expo-file-system';
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';

import { epubTheme, highlightStyle, highlightStyleScript } from '../../lib/epubTheme';
import { estimatedPercentage, locationsList, sectionAt } from '../../lib/epubPosition';
import {
  EPUB_PAGE_SNAP,
  EPUB_SCROLL_LOCK,
  EPUB_SELECTION_GUARD,
} from '../../lib/epubSelectionGuard';
import {
  selectionAction,
  takeSelectionScript,
  type SelectionAction,
} from '../../lib/epubSelectionAction';
import { initialDisplayScript } from '../../lib/epubDisplay';
import { epubPages } from '../../lib/labels';
import type { EpubHighlight } from '../../lib/quotes';
import { TapZones, type TapZonesHandle } from './TapZones';
import type { Palette } from '../../theme/tokens';

export type EpubViewHandle = {
  goToLocation: (cfi: string) => void;
  goToFraction: (fraction: number) => void;
  takeSelection: (action: SelectionAction['action']) => void;
};

type Props = {
  uri: string;
  initialCfi: string | undefined;
  initialLocations: string[] | null;
  onLocationsReady: (locations: string[]) => void;
  palette: Palette;
  fontSize: number;
  highlights: EpubHighlight[];
  onSaveQuote: (cfiRange: string, text: string) => void;
  onCopy: (text: string) => void;
  onHighlightPress: (id: string) => void;
  onLocation: (
    cfi: string,
    percentage: number | null,
    pages: { page: number; totalPages: number } | null,
  ) => void;
  onTap: () => void;
  onSelecting: (active: boolean) => void;
  onError: (message: string) => void;
};

const themeFor = (palette: Palette, fontSize: number): Theme => epubTheme(palette, fontSize);

const SELECTION_WATCH = `(function(){
  if (window.__dreadSelectionWatch) return;
  window.__dreadSelectionWatch = true;
  var active = false;
  var unlock = null;
  ${EPUB_SCROLL_LOCK}
  function release() {
    if (!unlock) return;
    unlock();
    unlock = null;
  }
  ['next', 'prev', 'display'].forEach(function (name) {
    var turn = rendition[name].bind(rendition);
    rendition[name] = function () {
      release();
      return turn.apply(null, arguments);
    };
  });
  rendition.on('resized', release);
  function bind(contents) {
    var doc = contents && contents.document;
    if (!doc || doc.__dreadSelection) return;
    doc.__dreadSelection = true;
    doc.addEventListener('selectionchange', function () {
      var selection = contents.window.getSelection();
      var next = !!selection && selection.rangeCount > 0 && !selection.isCollapsed;
      if (next === active) return;
      active = next;
      if (!next) release();
      else if (!unlock && rendition.manager && rendition.manager.container) {
        unlock = lockScroll(rendition.manager.container);
      }
      window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dreadSelection', active: next }));
    });
  }
  rendition.getContents().forEach(bind);
  rendition.hooks.content.register(bind);
})();
(function(){
  if (window.__dreadSelectionGuard) return;
  window.__dreadSelectionGuard = true;
  ${EPUB_SELECTION_GUARD}
  function guard(contents) {
    var doc = contents && contents.document;
    if (!doc || doc.__dreadSelectionGuard) return;
    doc.__dreadSelectionGuard = true;
    installSelectionGuard(doc, onVisiblePage(rendition, contents));
  }
  rendition.getContents().forEach(guard);
  rendition.hooks.content.register(guard);
})();
(function(){
  if (window.__dreadPageSnap) return;
  window.__dreadPageSnap = true;
  ${EPUB_PAGE_SNAP}
  installPageSnap(rendition);
})();
true;`;

const HIGHLIGHT_TAP_GRACE_MS = 150;

const REPORT_SECTIONS = `window.ReactNativeWebView.postMessage(JSON.stringify({ type: 'dreadSections', count: book.spine.length })); true;`;

const seekScript = (fraction: number, section: number | null) =>
  `(function(){var cfi=book.locations.length()?book.locations.cfiFromPercentage(${fraction}):null;if(cfi){rendition.display(cfi);return;}var section=${section === null ? 'null' : section}!==null?book.spine.get(${section ?? 0}):null;if(section){rendition.display(section.href);}})(); true;`;

const asAnnotation = (cfiRange: string) => ({ type: 'highlight', cfiRange }) as Annotation;

function percentageOf(location: Location, progress: number): number {
  const fromLocation = location.start.percentage;
  if (fromLocation > 0) return fromLocation;
  return Math.max(0, Math.min(1, progress / 100));
}

const Inner = forwardRef<EpubViewHandle, Props>(function Inner(
  {
    uri,
    initialCfi,
    initialLocations,
    onLocationsReady,
    palette,
    fontSize,
    highlights,
    onSaveQuote,
    onCopy,
    onHighlightPress,
    onLocation,
    onTap,
    onSelecting,
    onError,
  },
  ref,
) {
  const { width, height } = useWindowDimensions();
  const {
    goToLocation,
    goNext,
    goPrevious,
    changeTheme,
    changeFontSize,
    injectJavascript,
    addAnnotation,
    removeAnnotation,
  } = useReader();
  const theme = useMemo(() => themeFor(palette, fontSize), [palette, fontSize]);
  const [startup] = useState(() => `${SELECTION_WATCH}\n${initialDisplayScript(initialCfi)}`);
  const tint = useMemo(() => highlightStyle(palette), [palette]);
  const [selecting, setSelecting] = useState(false);
  const selectingRef = useRef(false);
  const [renders, setRenders] = useState(0);
  const applied = useRef(new Map<string, string>());
  const sections = useRef(0);
  const tapZones = useRef<TapZonesHandle>(null);
  const actions = useRef({ onSaveQuote, onCopy, onHighlightPress, onSelecting });

  useEffect(() => {
    actions.current = { onSaveQuote, onCopy, onHighlightPress, onSelecting };
  }, [onSaveQuote, onCopy, onHighlightPress, onSelecting]);

  const markSelecting = (active: boolean) => {
    selectingRef.current = active;
    setSelecting(active);
    actions.current.onSelecting(active);
  };

  const menuItems = useMemo(
    () => [
      {
        key: 'save-quote',
        label: 'Save quote',
        action: (cfiRange: string, text: string) => {
          actions.current.onSaveQuote(cfiRange, text);
          return true;
        },
      },
      {
        key: 'copy',
        label: 'Copy',
        action: (_cfiRange: string, text: string) => {
          actions.current.onCopy(text);
          return true;
        },
      },
    ],
    [],
  );

  useEffect(() => {
    if (renders === 0) return;
    injectJavascript(highlightStyleScript(tint));
    const wanted = new Map(highlights.map((h) => [h.cfi, h.id]));
    for (const cfi of applied.current.keys()) {
      if (!wanted.has(cfi)) removeAnnotation(asAnnotation(cfi));
    }
    for (const [cfi, id] of wanted) {
      if (!applied.current.has(cfi)) {
        addAnnotation(
          'highlight',
          cfi,
          { quoteId: id },
          { color: tint.color, opacity: tint.opacity },
        );
      }
    }
    applied.current = wanted;
  }, [renders, highlights, tint, injectJavascript, addAnnotation, removeAnnotation]);

  useImperativeHandle(
    ref,
    () => ({
      goToLocation,
      goToFraction: (fraction: number) =>
        injectJavascript(
          seekScript(fraction, sections.current > 0 ? sectionAt(fraction, sections.current) : null),
        ),
      takeSelection: (action: SelectionAction['action']) =>
        injectJavascript(takeSelectionScript(action)),
    }),
    [goToLocation, injectJavascript],
  );

  useEffect(() => {
    changeTheme(theme);
  }, [changeTheme, theme]);

  useEffect(() => {
    changeFontSize(`${fontSize}%`);
  }, [changeFontSize, fontSize]);

  return (
    <TapZones
      ref={tapZones}
      edgeDelayMs={highlights.length > 0 ? HIGHLIGHT_TAP_GRACE_MS : 0}
      onPrev={goPrevious}
      onNext={goNext}
      onCenter={onTap}
      blocked={() => selectingRef.current}
    >
      <Reader
        src={uri}
        fileSystem={useFileSystem}
        width={width}
        height={height}
        // The reader pastes this value verbatim into its WebView script, so it has to be JSON text.
        initialLocations={
          initialLocations ? (JSON.stringify(initialLocations) as unknown as string[]) : undefined
        }
        onLocationsReady={(_key, locations) => {
          const list = locationsList(locations);
          if (list) onLocationsReady(list);
        }}
        defaultTheme={theme}
        flow="paginated"
        enableSwipe={!selecting}
        menuItems={menuItems}
        injectedJavascript={startup}
        onWebViewMessage={(message: Record<string, unknown>) => {
          if (message.type === 'dreadSelection') markSelecting(message.active === true);
          const taken = selectionAction(message);
          if (taken?.action === 'copy') actions.current.onCopy(taken.text);
          if (taken?.action === 'quote') actions.current.onSaveQuote(taken.cfi, taken.text);
          if (message.type === 'dreadSections' && typeof message.count === 'number') {
            sections.current = message.count;
          }
        }}
        onPressAnnotation={(annotation) => {
          const data = annotation.data as { quoteId?: unknown } | undefined;
          const id =
            typeof data?.quoteId === 'string'
              ? data.quoteId
              : applied.current.get(annotation.cfiRange);
          if (!id) return;
          tapZones.current?.cancel();
          actions.current.onHighlightPress(id);
        }}
        onDisplayError={onError}
        onReady={() => {
          injectJavascript(REPORT_SECTIONS);
          applied.current = new Map();
          markSelecting(false);
          setRenders((count) => count + 1);
        }}
        onLocationChange={(totalLocations, location, progress) => {
          if (selectingRef.current) markSelecting(false);
          const pages = epubPages(totalLocations, location.start.location);
          onLocation(
            location.start.cfi,
            pages
              ? percentageOf(location, progress)
              : estimatedPercentage({
                  section: location.start.index,
                  sections: sections.current,
                  page: location.start.displayed.page,
                  pages: location.start.displayed.total,
                }),
            pages,
          );
        }}
        renderLoadingFileComponent={() => (
          <View style={[styles.loading, { backgroundColor: palette.bg }]}>
            <ActivityIndicator color={palette.accent} />
          </View>
        )}
      />
    </TapZones>
  );
});

export const EpubView = forwardRef<EpubViewHandle, Props>(function EpubView(props, ref) {
  return (
    <ReaderProvider>
      <View style={[styles.root, { backgroundColor: props.palette.bg }]}>
        <Inner ref={ref} {...props} />
      </View>
    </ReaderProvider>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
  loading: { flex: 1, alignItems: 'center', justifyContent: 'center' },
});
