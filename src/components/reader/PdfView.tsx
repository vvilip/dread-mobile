import { File, Paths } from 'expo-file-system';
import {
  type ComponentType,
  forwardRef,
  type Ref,
  useEffect,
  useImperativeHandle,
  useReducer,
  useRef,
  useState,
} from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeOut } from 'react-native-reanimated';
import { WebView } from 'react-native-webview';
import type {
  AndroidWebViewProps,
  IOSWebViewProps,
  WebViewMessageEvent,
} from 'react-native-webview/lib/WebViewTypes';

import {
  decodeViewerEvent,
  encodeViewerCommand,
  type ViewerCommand,
  type ViewerHighlight,
  type ViewerTheme,
} from '../../lib/pdfBridge';
import { curtain, initialCurtain } from '../../lib/reloadCurtain';
import { zoneAt } from '../../lib/tapZones';
import { dark, sepia, type Palette } from '../../theme/tokens';
import { PDF_VIEWER_HTML, PDF_VIEWER_VERSION } from './pdfViewerHtml.generated';

type WebViewHandle = { injectJavaScript: (script: string) => void };
type ViewerWebViewProps = AndroidWebViewProps &
  Pick<IOSWebViewProps, 'allowingReadAccessToURL' | 'bounces'> & { ref?: Ref<WebViewHandle> };
const ViewerWebView = WebView as unknown as ComponentType<ViewerWebViewProps>;

export type PdfViewHandle = {
  goToPage: (page: number, offset?: number) => void;
  clearSelection: () => void;
};

export type PdfSelection = { page: number; start: number; end: number; text: string };

type Props = {
  uri: string;
  initialPage: number;
  initialOffset: number;
  palette: Palette;
  highlights: ViewerHighlight[];
  onPage: (page: number, total: number, offset: number) => void;
  onTap: () => void;
  onSelection: (selection: PdfSelection | null) => void;
  onHighlightTap: (id: string) => void;
  onError: (message: string) => void;
};

function themeOf(palette: Palette): ViewerTheme {
  if (palette.bg === dark.bg) return 'dark';
  if (palette.bg === sepia.bg) return 'sepia';
  return 'light';
}

async function viewerFile(): Promise<string> {
  const file = new File(Paths.cache, `pdf-viewer-${PDF_VIEWER_VERSION}.html`);
  if (!file.exists) await file.write(PDF_VIEWER_HTML);
  return file.uri;
}

export const PdfView = forwardRef<PdfViewHandle, Props>(function PdfView(
  {
    uri,
    initialPage,
    initialOffset,
    palette,
    highlights,
    onPage,
    onTap,
    onSelection,
    onHighlightTap,
    onError,
  },
  ref,
) {
  const webview = useRef<WebViewHandle>(null);
  const [htmlUri, setHtmlUri] = useState<string | null>(null);
  const [curtainState, dispatch] = useReducer(curtain, 'pdf', initialCurtain);
  const initial = useRef({ page: initialPage, offset: initialOffset, palette });
  const callbacks = useRef({ onPage, onTap, onSelection, onHighlightTap, onError });
  const currentHighlights = useRef(highlights);

  useEffect(() => {
    callbacks.current = { onPage, onTap, onSelection, onHighlightTap, onError };
  }, [onPage, onTap, onSelection, onHighlightTap, onError]);

  useEffect(() => {
    let cancelled = false;
    viewerFile()
      .then((file) => !cancelled && setHtmlUri(file))
      .catch(() => !cancelled && callbacks.current.onError('Could not prepare the PDF viewer'));
    return () => {
      cancelled = true;
    };
  }, []);

  const send = (command: ViewerCommand) =>
    webview.current?.injectJavaScript(encodeViewerCommand(command));

  useImperativeHandle(ref, () => ({
    goToPage: (page: number, offset = 0) => send({ type: 'goTo', page, offset }),
    clearSelection: () => send({ type: 'clearSelection' }),
  }));

  useEffect(() => {
    currentHighlights.current = highlights;
    send({ type: 'highlights', items: highlights });
  }, [highlights]);

  useEffect(() => {
    send({ type: 'theme', background: palette.bg, mode: themeOf(palette) });
  }, [palette]);

  const onMessage = (event: WebViewMessageEvent) => {
    const message = decodeViewerEvent(event.nativeEvent.data);
    if (!message) return;
    if (message.type === 'ready') {
      send({ type: 'highlights', items: currentHighlights.current });
      setTimeout(() => dispatch({ type: 'loaded' }), 60);
    } else if (message.type === 'position') {
      callbacks.current.onPage(message.page, message.totalPages, message.offset);
    } else if (message.type === 'tap') {
      const zone = zoneAt(message.x);
      if (zone === 'prev') send({ type: 'turn', delta: -1 });
      else if (zone === 'next') send({ type: 'turn', delta: 1 });
      else callbacks.current.onTap();
    } else if (message.type === 'selection') {
      const { page, start, end, text } = message;
      callbacks.current.onSelection({ page, start, end, text });
    } else if (message.type === 'selectionCleared') {
      callbacks.current.onSelection(null);
    } else if (message.type === 'highlightTap') {
      callbacks.current.onHighlightTap(message.id);
    } else {
      callbacks.current.onError(message.message);
    }
  };

  const boot = `window.__DREAD_PDF__=${JSON.stringify({
    fileUri: uri,
    page: initial.current.page,
    offset: initial.current.offset,
    background: initial.current.palette.bg,
    mode: themeOf(initial.current.palette),
  }).replace(/</g, '\\u003c')};true;`;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      {htmlUri ? (
        <ViewerWebView
          ref={webview}
          source={{ uri: htmlUri }}
          originWhitelist={['*']}
          allowFileAccess
          allowFileAccessFromFileURLs
          allowingReadAccessToURL={Paths.document.uri}
          injectedJavaScriptBeforeContentLoaded={boot}
          onMessage={onMessage}
          onError={() => callbacks.current.onError('Could not open this PDF')}
          setBuiltInZoomControls
          setDisplayZoomControls={false}
          overScrollMode="never"
          bounces={false}
          javaScriptEnabled
          style={[styles.root, { backgroundColor: palette.bg }]}
          containerStyle={{ backgroundColor: palette.bg }}
        />
      ) : null}
      {curtainState.covered ? (
        <Animated.View
          pointerEvents="none"
          exiting={FadeOut.duration(180)}
          style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }]}
        />
      ) : null}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { flex: 1 },
});
