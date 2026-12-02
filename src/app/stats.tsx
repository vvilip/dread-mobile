import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Heatmap } from '../components/Heatmap';
import { Icon } from '../components/Icon';
import { Segmented } from '../components/ui';
import type { ApiClient } from '../lib/api/client';
import type { Stats } from '../lib/api/types';
import { formatDuration, localToday, rangeFor, type RangeKey } from '../lib/stats';
import { useApp } from '../state/app';
import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

const RANGES: { value: RangeKey; label: string }[] = [
  { value: '7d', label: '7D' },
  { value: '30d', label: '30D' },
  { value: '12m', label: '12M' },
  { value: 'year', label: 'Year' },
  { value: 'all', label: 'All' },
];

function useCountUp(target: number, decimals = 0): string {
  const reduceMotion = useReducedMotion();
  const [animated, setAnimated] = useState(0);
  const from = useRef(0);

  useEffect(() => {
    if (reduceMotion) return;
    const start = Date.now();
    const origin = from.current;
    let frame = 0;
    const tick = () => {
      const t = Math.min(1, (Date.now() - start) / 700);
      const eased = 1 - Math.pow(1 - t, 3);
      setAnimated(origin + (target - origin) * eased);
      if (t < 1) frame = requestAnimationFrame(tick);
      else from.current = target;
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [reduceMotion, target]);

  const value = reduceMotion ? target : animated;
  return decimals ? value.toFixed(decimals) : Math.round(value).toLocaleString();
}

function StatCard({
  label,
  value,
  suffix,
  index,
}: {
  label: string;
  value: number;
  suffix?: string;
  index: number;
}) {
  const { palette } = useTheme();
  const reduceMotion = useReducedMotion();
  const display = useCountUp(value, value % 1 !== 0 ? 1 : 0);
  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(index * 60)
              .springify()
              .stiffness(spring.stiffness)
              .damping(spring.damping)
      }
      style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.line }]}
    >
      <Text style={[styles.cardLabel, { color: palette.muted }]}>{label}</Text>
      <Text style={[styles.cardValue, { color: palette.ink }]}>
        {display}
        {suffix ? (
          <Text style={[styles.cardSuffix, { color: palette.muted }]}> {suffix}</Text>
        ) : null}
      </Text>
    </Animated.View>
  );
}

async function fetchStats(
  api: ApiClient,
  range: RangeKey,
  today: string,
): Promise<{ heat: Stats; stats: Stats } | { error: string }> {
  try {
    const [heat, stats] = await Promise.all([
      api.stats(rangeFor('12m', today)),
      api.stats(rangeFor(range, today)),
    ]);
    return { heat, stats };
  } catch (e) {
    return { error: e instanceof Error ? e.message : 'Could not load statistics' };
  }
}

export default function StatsScreen() {
  const { palette } = useTheme();
  const app = useApp();
  const insets = useSafeAreaInsets();
  const [range, setRange] = useState<RangeKey>('30d');
  const [heat, setHeat] = useState<Stats | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const today = localToday();

  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!app.api) return;
    let cancelled = false;
    void fetchStats(app.api, range, today).then((result) => {
      if (cancelled) return;
      if ('error' in result) setError(result.error);
      else {
        setHeat(result.heat);
        setStats(result.stats);
        setError(null);
      }
      setLoading(false);
    });
    return () => {
      cancelled = true;
    };
  }, [app.api, range, today, reload]);

  const load = () => {
    setLoading(true);
    setReload((n) => n + 1);
  };

  const avg = stats && stats.secondsRead > 0 ? stats.pagesRead / (stats.secondsRead / 3600) : 0;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 20,
          gap: 22,
        }}
        refreshControl={
          <RefreshControl
            refreshing={loading}
            onRefresh={load}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
      >
        <View style={styles.header}>
          <Pressable
            onPress={() => router.back()}
            hitSlop={12}
            accessibilityLabel="Back to library"
            style={[styles.back, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Icon name="chevron-left" size={22} color={palette.ink} />
          </Pressable>
          <Text style={[styles.title, { color: palette.ink }]}>Stats</Text>
        </View>

        <View
          style={[styles.panel, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <View style={styles.panelHead}>
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              {(heat?.pagesRead ?? 0).toLocaleString()} pages
            </Text>
            <Text style={[styles.section, { color: palette.muted }]}>LAST 12 MONTHS</Text>
          </View>
          <Heatmap days={heat?.days ?? []} end={today} />
        </View>

        <Segmented<RangeKey> options={RANGES} value={range} onChange={setRange} />

        {error ? <Text style={[styles.error, { color: palette.accent }]}>{error}</Text> : null}

        <View style={styles.grid}>
          <StatCard index={0} label="Pages read" value={stats?.pagesRead ?? 0} />
          <StatCard index={1} label="Books finished" value={stats?.booksFinished ?? 0} />
          <StatCard
            index={2}
            label="Reading time"
            value={Math.round((stats?.secondsRead ?? 0) / 360) / 10}
            suffix="h"
          />
          <StatCard index={3} label="Pages / hour" value={Math.round(avg * 10) / 10} />
        </View>

        {stats ? (
          <View style={[styles.totals, { borderColor: palette.line }]}>
            {(
              [
                ['Books', stats.totals.books],
                ['Reading', stats.totals.reading],
                ['Planned', stats.totals.planned],
                ['Done', stats.totals.done],
              ] as const
            ).map(([label, value]) => (
              <View key={label} style={styles.total}>
                <Text style={[styles.totalValue, { color: palette.ink }]}>{value}</Text>
                <Text style={[styles.totalLabel, { color: palette.muted }]}>{label}</Text>
              </View>
            ))}
          </View>
        ) : null}

        <View style={styles.books}>
          <Text style={[styles.section, { color: palette.muted }]}>BY BOOK</Text>
          {stats && stats.books.length === 0 ? (
            <Text style={[styles.empty, { color: palette.muted }]}>
              No pages read in this period yet.
            </Text>
          ) : null}
          {stats?.books.map((book, index) => {
            const share = stats.pagesRead > 0 ? book.pages / stats.pagesRead : 0;
            return (
              <Animated.View
                key={book.bookId}
                entering={FadeInDown.delay(Math.min(index, 10) * 40).duration(220)}
                style={[styles.bookRow, { borderColor: palette.line }]}
              >
                <View style={styles.bookHead}>
                  <View style={styles.bookText}>
                    <Text numberOfLines={1} style={[styles.bookTitle, { color: palette.ink }]}>
                      {book.title}
                    </Text>
                    <Text numberOfLines={1} style={[styles.bookMeta, { color: palette.muted }]}>
                      {book.pages} pages · {formatDuration(book.seconds)}
                      {book.pagesPerHour !== null ? ` · ${Math.round(book.pagesPerHour)} p/h` : ''}
                    </Text>
                  </View>
                  {book.status === 'DONE' ? (
                    <View style={[styles.doneBadge, { backgroundColor: palette.accent }]}>
                      <Icon name="check" size={11} color={palette.accentInk} />
                    </View>
                  ) : null}
                </View>
                <View style={[styles.shareTrack, { backgroundColor: palette.line }]}>
                  <View
                    style={[
                      styles.shareFill,
                      { backgroundColor: palette.accent, width: `${Math.max(2, share * 100)}%` },
                    ]}
                  />
                </View>
              </Animated.View>
            );
          })}
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  title: { fontFamily: fonts.display, fontSize: 38, letterSpacing: -1 },
  panel: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  panelTitle: { fontFamily: fonts.display, fontSize: 20 },
  section: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 1.2 },
  error: { fontFamily: fonts.uiMedium, fontSize: 13 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  card: {
    flexBasis: '47%',
    flexGrow: 1,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 6,
  },
  cardLabel: { fontFamily: fonts.uiMedium, fontSize: 12 },
  cardValue: { fontFamily: fonts.display, fontSize: 30, letterSpacing: -0.5 },
  cardSuffix: { fontFamily: fonts.uiMedium, fontSize: 14 },
  totals: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 14,
  },
  total: { alignItems: 'center', flex: 1 },
  totalValue: { fontFamily: fonts.display, fontSize: 22 },
  totalLabel: { fontFamily: fonts.ui, fontSize: 12 },
  books: { gap: 12 },
  empty: { fontFamily: fonts.ui, fontSize: 14 },
  bookRow: { gap: 8, paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  bookHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  bookText: { flex: 1, gap: 2 },
  bookTitle: { fontFamily: fonts.uiBold, fontSize: 15 },
  bookMeta: { fontFamily: fonts.ui, fontSize: 12 },
  doneBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareTrack: { height: 4, borderRadius: 2, overflow: 'hidden' },
  shareFill: { height: '100%', borderRadius: 2 },
});
