import * as Haptics from 'expo-haptics';
import { useEffect, useRef } from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutRectangle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import type { Shelf } from '../lib/library';
import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

type Props = {
  value: Shelf;
  counts: Record<Shelf, number>;
  onChange: (shelf: Shelf) => void;
};

const TABS: { value: Shelf; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'READING', label: 'Reading' },
  { value: 'PLANNED', label: 'Planned' },
  { value: 'DONE', label: 'Done' },
];

export function ShelfTabs({ value, counts, onChange }: Props) {
  const { palette } = useTheme();
  const reduceMotion = useReducedMotion();
  const layouts = useRef(new Map<Shelf, LayoutRectangle>());
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  function moveTo(shelf: Shelf, animate: boolean) {
    const layout = layouts.current.get(shelf);
    if (!layout) return;
    if (animate && !reduceMotion) {
      x.set(withSpring(layout.x, spring));
      width.set(withSpring(layout.width, spring));
    } else {
      x.set(layout.x);
      width.set(layout.width);
    }
  }

  useEffect(() => {
    moveTo(value, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const indicator = useAnimatedStyle(() => ({
    width: width.value,
    transform: [{ translateX: x.value }],
  }));

  return (
    <View style={[styles.root, { backgroundColor: palette.line }]} accessibilityRole="tablist">
      <Animated.View style={[styles.indicator, { backgroundColor: palette.surface }, indicator]} />
      {TABS.map((tab) => {
        const active = tab.value === value;
        return (
          <Pressable
            key={tab.value}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${tab.label}, ${counts[tab.value]} books`}
            onLayout={(e) => {
              layouts.current.set(tab.value, e.nativeEvent.layout);
              if (active) moveTo(tab.value, false);
            }}
            onPress={() => {
              if (active) return;
              void Haptics.selectionAsync();
              onChange(tab.value);
            }}
            style={styles.tab}
          >
            <Text style={[styles.label, { color: active ? palette.ink : palette.muted }]}>
              {tab.label}
            </Text>
            <Text style={[styles.count, { color: active ? palette.accent : palette.muted }]}>
              {counts[tab.value]}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flexDirection: 'row', borderRadius: radius.pill, padding: 3 },
  indicator: {
    position: 'absolute',
    top: 3,
    bottom: 3,
    left: 0,
    borderRadius: radius.pill,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    elevation: 1,
  },
  tab: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 5,
    paddingVertical: 8,
  },
  label: { fontFamily: fonts.uiMedium, fontSize: 13 },
  count: { fontFamily: fonts.uiBold, fontSize: 11 },
});
