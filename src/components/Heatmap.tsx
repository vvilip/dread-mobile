import * as Haptics from 'expo-haptics';
import { useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, Text, View, type ScrollViewInstance } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';
import Svg, { Rect, Text as SvgText } from 'react-native-svg';

import type { StatsDay } from '../lib/api/types';
import { formatDuration, heatmapGrid, monthLabels, type HeatCell } from '../lib/stats';
import { fonts, radius } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

type Props = { days: readonly StatsDay[]; end: string };

const CELL = 13;
const GAP = 3;
const STEP = CELL + GAP;
const LABEL_HEIGHT = 16;
const WEEKDAY_WIDTH = 24;
const OPACITY = [0, 0.28, 0.5, 0.75, 1];

function prettyDate(day: string): string {
  return new Date(`${day}T12:00:00`).toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function Heatmap({ days, end }: Props) {
  const { palette } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const [selected, setSelected] = useState<HeatCell | null>(null);
  const grid = useMemo(() => heatmapGrid(days, end), [days, end]);
  const months = useMemo(() => monthLabels(grid), [grid]);
  const width = grid.length * STEP;
  const height = LABEL_HEIGHT + 7 * STEP;

  function fill(level: number) {
    return level === 0 ? palette.line : palette.accent;
  }

  return (
    <View style={styles.root}>
      <View style={styles.row}>
        <View style={[styles.weekdays, { paddingTop: LABEL_HEIGHT }]}>
          {['Mon', '', 'Wed', '', 'Fri', '', ''].map((label, index) => (
            <Text key={index} style={[styles.weekday, { color: palette.muted }]}>
              {label}
            </Text>
          ))}
        </View>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: false })}
        >
          <Svg width={width} height={height} accessibilityLabel="Pages read per day">
            {months.map((m) => (
              <SvgText
                key={`${m.column}-${m.label}`}
                x={m.column * STEP}
                y={11}
                fontSize={10}
                fill={palette.muted}
                fontFamily={fonts.uiMedium}
              >
                {m.label}
              </SvgText>
            ))}
            {grid.map((week, w) =>
              week.map((cell, d) =>
                cell ? (
                  <Rect
                    key={cell.date}
                    x={w * STEP}
                    y={LABEL_HEIGHT + d * STEP}
                    width={CELL}
                    height={CELL}
                    rx={3}
                    fill={fill(cell.level)}
                    fillOpacity={cell.level === 0 ? 1 : OPACITY[cell.level]}
                    stroke={selected?.date === cell.date ? palette.ink : 'transparent'}
                    strokeWidth={1.5}
                    onPress={() => {
                      void Haptics.selectionAsync();
                      setSelected((current) => (current?.date === cell.date ? null : cell));
                    }}
                  />
                ) : null,
              ),
            )}
          </Svg>
        </ScrollView>
      </View>

      <View style={styles.footer}>
        {selected ? (
          <Animated.Text
            key={selected.date}
            entering={FadeIn.duration(150)}
            exiting={FadeOut.duration(100)}
            style={[styles.tooltip, { color: palette.ink, backgroundColor: palette.line }]}
          >
            {selected.pages} {selected.pages === 1 ? 'page' : 'pages'}
            {selected.seconds > 0 ? ` · ${formatDuration(selected.seconds)}` : ''} ·{' '}
            {prettyDate(selected.date)}
          </Animated.Text>
        ) : (
          <Text style={[styles.hint, { color: palette.muted }]}>Tap a day for details</Text>
        )}
        <View style={styles.legend}>
          <Text style={[styles.hint, { color: palette.muted }]}>Less</Text>
          {OPACITY.map((opacity, level) => (
            <View
              key={level}
              style={[
                styles.legendCell,
                { backgroundColor: fill(level), opacity: level === 0 ? 1 : opacity },
              ]}
            />
          ))}
          <Text style={[styles.hint, { color: palette.muted }]}>More</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 10 },
  row: { flexDirection: 'row' },
  weekdays: { width: WEEKDAY_WIDTH },
  weekday: { height: STEP, fontFamily: fonts.ui, fontSize: 9, lineHeight: CELL },
  footer: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  tooltip: {
    fontFamily: fonts.uiMedium,
    fontSize: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radius.pill,
    overflow: 'hidden',
    flexShrink: 1,
  },
  hint: { fontFamily: fonts.ui, fontSize: 11 },
  legend: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  legendCell: { width: 10, height: 10, borderRadius: 2 },
});
