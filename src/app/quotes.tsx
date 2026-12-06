import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { QuoteSheet } from '../components/QuoteSheet';
import type { Quote } from '../lib/api/types';
import { highlightParts } from '../lib/labels';
import { filterQuotes, quoteBooks, quoteMeta, withoutQuote, withQuote } from '../lib/quotes';
import { errorMessage } from '../lib/social';
import { useApp } from '../state/app';
import { fonts, radius, spring, type Palette } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

function Highlighted({
  text,
  query,
  palette,
  style,
  numberOfLines,
}: {
  text: string;
  query: string;
  palette: Palette;
  style: object;
  numberOfLines: number;
}) {
  return (
    <Text numberOfLines={numberOfLines} style={style}>
      {highlightParts(text, query).map((part, index) => (
        <Text key={index} style={part.match ? { color: palette.accent } : undefined}>
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

export default function QuotesScreen() {
  const { palette } = useTheme();
  const app = useApp();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [quotes, setQuotes] = useState<Quote[] | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const [book, setBook] = useState<string | null>(null);
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState<Quote | null>(null);
  const { api, books, refresh } = app;

  const load = useCallback(async () => {
    if (!api) return;
    try {
      setQuotes(await api.listQuotes());
      setFailed(null);
    } catch (e) {
      setFailed(errorMessage(e));
    }
  }, [api]);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const reload = useCallback(async () => {
    setReloading(true);
    await load();
    setReloading(false);
  }, [load]);

  const all = useMemo(() => quotes ?? [], [quotes]);
  const bookOptions = useMemo(() => quoteBooks(all), [all]);
  const activeBook = bookOptions.some((option) => option.key === book) ? book : null;
  const visible = useMemo(
    () => filterQuotes(all, { book: activeBook, query }),
    [all, activeBook, query],
  );

  async function openInBook(quote: Quote) {
    const bookId = quote.bookId;
    if (!bookId || !quote.readable) return;
    if (!books.some((b) => b.id === bookId)) await refresh();
    setOpen(null);
    router.push({ pathname: '/reader/[id]', params: { id: bookId, anchor: quote.anchor } });
  }

  const chip = (key: string | null, label: string) => {
    const active = activeBook === key;
    return (
      <Pressable
        key={key ?? 'all'}
        onPress={() => setBook(key)}
        accessibilityRole="button"
        accessibilityState={{ selected: active }}
        style={[
          styles.chip,
          active
            ? { backgroundColor: palette.ink, borderColor: palette.ink }
            : { borderColor: palette.line },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[styles.chipText, { color: active ? palette.bg : palette.ink }]}
        >
          {label}
        </Text>
      </Pressable>
    );
  };

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityLabel="Back to library"
          style={[styles.back, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Icon name="chevron-left" size={22} color={palette.ink} />
        </Pressable>
        <Text style={[styles.title, { color: palette.ink }]}>Quotes</Text>
      </View>

      {all.length > 0 ? (
        <>
          <View
            style={[styles.search, { backgroundColor: palette.surface, borderColor: palette.line }]}
          >
            <Icon name="search" size={17} color={palette.muted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search quotes, notes, books"
              placeholderTextColor={palette.muted}
              autoCorrect={false}
              returnKeyType="search"
              accessibilityLabel="Search quotes"
              style={[styles.searchInput, { color: palette.ink }]}
            />
            {query ? (
              <Pressable onPress={() => setQuery('')} hitSlop={10} accessibilityLabel="Clear">
                <Icon name="x" size={17} color={palette.muted} />
              </Pressable>
            ) : null}
          </View>
          {bookOptions.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.chips}
            >
              {chip(null, 'All books')}
              {bookOptions.map((option) => chip(option.key, `${option.title} · ${option.count}`))}
            </ScrollView>
          ) : null}
        </>
      ) : null}
    </View>
  );

  const empty =
    quotes === null && !failed ? undefined : (
      <Animated.View entering={FadeIn.duration(250)} style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: palette.ink }]}>
          {failed ? 'Couldn’t load quotes' : all.length > 0 ? 'No matches' : 'No quotes yet'}
        </Text>
        <Text style={[styles.emptyText, { color: palette.muted }]}>
          {failed
            ? failed
            : all.length > 0
              ? 'Try another search or book.'
              : 'Select text while reading and tap “Save quote”. Your quotes are private.'}
        </Text>
      </Animated.View>
    );

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <FlatList
        data={visible}
        keyExtractor={(q) => q.id}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 20,
          gap: 12,
        }}
        refreshControl={
          <RefreshControl
            refreshing={reloading}
            onRefresh={() => void reload()}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
        renderItem={({ item, index }) => (
          <Animated.View
            entering={
              reduceMotion
                ? undefined
                : FadeInDown.delay(Math.min(index, 10) * 40)
                    .springify()
                    .stiffness(spring.stiffness)
                    .damping(spring.damping)
            }
          >
            <Pressable
              onPress={() => setOpen(item)}
              accessibilityRole="button"
              accessibilityHint="Shows actions for this quote"
              style={({ pressed }) => [
                styles.card,
                { backgroundColor: palette.surface, borderColor: palette.line },
                pressed && { opacity: 0.85 },
              ]}
            >
              <View style={[styles.rule, { backgroundColor: palette.accent }]} />
              <View style={styles.cardBody}>
                <Highlighted
                  text={`“${item.text}”`}
                  query={query}
                  palette={palette}
                  numberOfLines={6}
                  style={[styles.quote, { color: palette.ink }]}
                />
                {item.note ? (
                  <View style={styles.noteRow}>
                    <Icon name="edit-3" size={13} color={palette.muted} />
                    <Highlighted
                      text={item.note}
                      query={query}
                      palette={palette}
                      numberOfLines={3}
                      style={[styles.note, { color: palette.muted }]}
                    />
                  </View>
                ) : null}
                <View style={styles.source}>
                  <Highlighted
                    text={
                      item.bookAuthor ? `${item.bookTitle} – ${item.bookAuthor}` : item.bookTitle
                    }
                    query={query}
                    palette={palette}
                    numberOfLines={1}
                    style={[styles.book, { color: palette.ink }]}
                  />
                  <Text style={[styles.meta, { color: palette.muted }]}>
                    {item.readable
                      ? quoteMeta(item)
                      : `${quoteMeta(item)} · Book no longer available`}
                  </Text>
                </View>
              </View>
            </Pressable>
          </Animated.View>
        )}
      />

      <QuoteSheet
        quote={open}
        onClose={() => setOpen(null)}
        onOpen={(quote) => void openInBook(quote)}
        onChange={(quote) => {
          setQuotes((current) => withQuote(current ?? [], quote));
          setOpen(quote);
        }}
        onDelete={(id) => setQuotes((current) => withoutQuote(current ?? [], id))}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerBlock: { gap: 16, marginBottom: 6 },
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
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 46,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
  },
  searchInput: { flex: 1, fontFamily: fonts.ui, fontSize: 15, height: '100%' },
  chips: { gap: 8, paddingRight: 20 },
  chip: {
    height: 34,
    maxWidth: 240,
    borderRadius: radius.pill,
    borderWidth: 1,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  chipText: { fontFamily: fonts.uiMedium, fontSize: 13 },
  card: {
    flexDirection: 'row',
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  rule: { width: 3, opacity: 0.7 },
  cardBody: { flex: 1, padding: 16, gap: 10 },
  quote: { fontFamily: fonts.displayItalic, fontSize: 17, lineHeight: 24 },
  noteRow: { flexDirection: 'row', gap: 8, alignItems: 'flex-start' },
  note: { flex: 1, fontFamily: fonts.ui, fontSize: 13, lineHeight: 18 },
  source: { gap: 2 },
  book: { fontFamily: fonts.uiBold, fontSize: 13 },
  meta: { fontFamily: fonts.ui, fontSize: 12 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26 },
  emptyText: { fontFamily: fonts.ui, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
