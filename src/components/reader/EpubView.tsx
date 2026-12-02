import {
  Reader,
  ReaderProvider,
  useReader,
  type Location,
  type Theme,
} from '@epubjs-react-native/core';
import { useFileSystem } from '@epubjs-react-native/expo-file-system';
import { forwardRef, useEffect, useImperativeHandle } from 'react';
import { ActivityIndicator, StyleSheet, useWindowDimensions, View } from 'react-native';

import { epubTheme } from '../../lib/epubTheme';
import { epubPages } from '../../lib/labels';
import { TapZones } from './TapZones';
import type { Palette } from '../../theme/tokens';

export type EpubViewHandle = {
  goToLocation: (cfi: string) => void;
  goToFraction: (fraction: number) => void;
};

type Props = {
  uri: string;
  initialCfi: string | undefined;
  palette: Palette;
  fontSize: number;
  onLocation: (
    cfi: string,
    percentage: number,
    pages: { page: number; totalPages: number } | null,
  ) => void;
  onTap: () => void;
  onError: (message: string) => void;
};

const themeFor = (palette: Palette): Theme => epubTheme(palette);

function percentageOf(location: Location, progress: number): number {
  const fromLocation = location.start.percentage;
  if (fromLocation > 0) return fromLocation;
  return Math.max(0, Math.min(1, progress / 100));
}

const Inner = forwardRef<EpubViewHandle, Props>(function Inner(
  { uri, initialCfi, palette, fontSize, onLocation, onTap, onError },
  ref,
) {
  const { width, height } = useWindowDimensions();
  const { goToLocation, goNext, goPrevious, changeTheme, changeFontSize, injectJavascript } =
    useReader();

  useImperativeHandle(
    ref,
    () => ({
      goToLocation,
      goToFraction: (fraction: number) =>
        injectJavascript(
          `(function(){var cfi=book.locations.cfiFromPercentage(${fraction});if(cfi){rendition.display(cfi);}})(); true;`,
        ),
    }),
    [goToLocation, injectJavascript],
  );

  useEffect(() => {
    changeTheme(themeFor(palette));
  }, [changeTheme, palette]);

  useEffect(() => {
    changeFontSize(`${fontSize}%`);
  }, [changeFontSize, fontSize]);

  return (
    <TapZones onPrev={goPrevious} onNext={goNext} onCenter={onTap}>
      <Reader
        src={uri}
        fileSystem={useFileSystem}
        width={width}
        height={height}
        initialLocation={initialCfi}
        defaultTheme={themeFor(palette)}
        flow="paginated"
        enableSwipe
        onDisplayError={onError}
        onReady={() => changeFontSize(`${fontSize}%`)}
        onLocationChange={(totalLocations, location, progress) => {
          onLocation(
            location.start.cfi,
            percentageOf(location, progress),
            epubPages(totalLocations, location.start.location),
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
