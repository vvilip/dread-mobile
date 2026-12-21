import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import {
  Alert,
  FlatList,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, useReducedMotion } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCover } from '../../components/BookCover';
import { Heatmap } from '../../components/Heatmap';
import { Icon } from '../../components/Icon';
import { PillButton } from '../../components/SocialRow';
import { Button } from '../../components/ui';
import { ApiError, type ApiClient } from '../../lib/api/client';
import type { Activity, FriendBook, Loan } from '../../lib/api/types';
import { errorMessage, libraryLoanFrom, pendingRequestFor, returnPrompt } from '../../lib/social';
import { totalPages } from '../../lib/stats';
import { useApp } from '../../state/app';
import { useToast } from '../../state/toast';
import { fonts, radius, spring } from '../../theme/tokens';
import { useTheme } from '../../theme/ThemeProvider';

const GAP = 18;
const PADDING = 20;
const MIN_CARD = 140;

function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

async function fetchBooks(
  api: ApiClient,
  friendId: string,
  name: string,
): Promise<{ books: FriendBook[] } | { error: string }> {
  try {
    return { books: await api.friendBooks(friendId) };
  } catch (e) {
    return {
      error:
        e instanceof ApiError && e.status === 404
          ? `You and ${name} are no longer friends.`
          : errorMessage(e),
    };
  }
}

export default function FriendLibraryScreen() {
  const { id, username } = useLocalSearchParams<{ id: string; username?: string }>();
  const { palette } = useTheme();
  const app = useApp();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const { width } = useWindowDimensions();
  const [books, setBooks] = useState<FriendBook[] | null>(null);
  const [activity, setActivity] = useState<Activity | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const { api, refreshSocial } = app;
  const name = username ?? 'Friend';

  const columns = Math.max(2, Math.floor((width - PADDING * 2 + GAP) / (MIN_CARD + GAP)));
  const cardWidth = (width - PADDING * 2 - GAP * (columns - 1)) / columns;

  const outgoing = app.loans?.outgoing ?? [];
  const libraryLoan = libraryLoanFrom(id, outgoing);

  useEffect(() => {
    if (!api) return;
    let cancelled = false;
    void fetchBooks(api, id, name).then((result) => {
      if (cancelled) return;
      if ('error' in result) setError(result.error);
      else {
        setBooks(result.books);
        setError(null);
      }
      setLoading(false);
    });
    api
      .friendActivity(id)
      .then((result) => !cancelled && setActivity(result))
      .catch(() => !cancelled && setActivity(null));
    return () => {
      cancelled = true;
    };
  }, [api, id, name, reloadKey]);

  useEffect(() => {
    void refreshSocial();
  }, [refreshSocial]);

  const load = () => setReloadKey((n) => n + 1);

  async function reload() {
    setLoading(true);
    load();
    await refreshSocial();
  }

  async function run(
    key: string,
    action: (client: ApiClient) => Promise<unknown>,
    success?: string,
  ) {
    if (!api) return;
    setBusy(key);
    try {
      await action(api);
      if (success) toast(success, 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      load();
      await refreshSocial();
      setBusy(null);
    }
  }

  function withdraw(loan: Loan) {
    confirm(
      'Withdraw request?',
      loan.book
        ? `${name} will no longer see your request for “${loan.book.title}”.`
        : `${name} will no longer see your request for their whole library.`,
      'Withdraw',
      () => void run(loan.id, (client) => client.deleteLoan(loan.id)),
    );
  }

  function returnLibrary(loan: Loan) {
    const { title, message } = returnPrompt(loan, app.books);
    confirm(title, message, 'Return', async () => {
      setBusy(loan.id);
      await app.endLoan(loan);
      load();
      setBusy(null);
    });
  }

  async function read(book: FriendBook) {
    if (!app.books.some((b) => b.id === book.id)) await app.refresh();
    router.push({ pathname: '/reader/[id]', params: { id: book.id } });
  }

  function onLibraryAction() {
    if (!libraryLoan) {
      void run(
        'library',
        (client) => client.requestLibraryLoan(id),
        `Asked ${name} to lend you their library`,
      );
    } else if (libraryLoan.status === 'PENDING') {
      withdraw(libraryLoan);
    } else {
      returnLibrary(libraryLoan);
    }
  }

  function bookAction(book: FriendBook) {
    const key = `book:${book.id}`;
    if (book.access === 'BORROWED') {
      return (
        <PillButton
          label="Read"
          icon="book-open"
          variant="primary"
          disabled={busy !== null}
          onPress={() => void read(book)}
        />
      );
    }
    if (book.access === 'REQUESTED') {
      return (
        <PillButton
          label="Requested"
          icon="clock"
          loading={busy === key}
          disabled={busy !== null}
          onPress={() => {
            const loan = pendingRequestFor(book.id, id, outgoing);
            if (loan) withdraw(loan);
            else void refreshSocial();
          }}
        />
      );
    }
    return (
      <PillButton
        label="Request to borrow"
        loading={busy === key}
        disabled={busy !== null}
        onPress={() =>
          void run(
            key,
            (client) => client.requestBookLoan(book.id),
            `Asked ${name} to lend you “${book.title}”`,
          )
        }
      />
    );
  }

  const libraryLabel = !libraryLoan
    ? 'Request whole library'
    : libraryLoan.status === 'PENDING'
      ? 'Whole library requested'
      : 'Whole library borrowed';

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.header}>
        <Pressable
          onPress={() => router.back()}
          hitSlop={12}
          accessibilityLabel="Back to friends"
          style={[styles.back, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Icon name="chevron-left" size={22} color={palette.ink} />
        </Pressable>
        <View style={styles.titles}>
          <Text numberOfLines={1} style={[styles.title, { color: palette.ink }]}>
            {name}
          </Text>
          {books ? (
            <Text style={[styles.subtitle, { color: palette.muted }]}>
              {books.length} {books.length === 1 ? 'book' : 'books'}
            </Text>
          ) : null}
        </View>
      </View>
      {books && books.length > 0 ? (
        <Button
          label={libraryLabel}
          icon={!libraryLoan ? 'layers' : libraryLoan.status === 'PENDING' ? 'clock' : 'check'}
          variant={libraryLoan ? 'ghost' : 'primary'}
          loading={busy === 'library' || (libraryLoan !== null && busy === libraryLoan.id)}
          disabled={busy !== null}
          onPress={onLibraryAction}
        />
      ) : null}
      {error ? <Text style={[styles.error, { color: palette.accent }]}>{error}</Text> : null}
      {activity && !error ? (
        <View
          style={[styles.panel, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <View style={styles.panelHead}>
            <Text style={[styles.panelTitle, { color: palette.ink }]}>
              {totalPages(activity.days).toLocaleString()} pages
            </Text>
            <Text style={[styles.section, { color: palette.muted }]}>LAST 12 MONTHS</Text>
          </View>
          <Heatmap days={activity.days} end={activity.to} />
        </View>
      ) : null}
    </View>
  );

  const empty =
    books && !error ? (
      <Animated.View entering={FadeIn.duration(250)} style={styles.empty}>
        <Text style={[styles.emptyTitle, { color: palette.ink }]}>Nothing here yet</Text>
        <Text style={[styles.emptyText, { color: palette.muted }]}>
          {name} has no books on their shelf.
        </Text>
      </Animated.View>
    ) : undefined;

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <FlatList
        key={columns}
        data={books ?? []}
        keyExtractor={(b) => b.id}
        numColumns={columns}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{
          paddingHorizontal: PADDING,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          gap: 26,
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={empty}
        refreshControl={
          <RefreshControl
            refreshing={loading}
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
                : FadeInDown.delay(Math.min(index, 12) * 40)
                    .springify()
                    .stiffness(spring.stiffness)
                    .damping(spring.damping)
            }
            style={{ width: cardWidth }}
          >
            <View style={styles.shadow}>
              <BookCover book={item} width={cardWidth} />
              <View style={[styles.format, { backgroundColor: palette.surface }]}>
                <Text style={[styles.formatText, { color: palette.muted }]}>{item.format}</Text>
              </View>
            </View>
            <Text numberOfLines={2} style={[styles.bookTitle, { color: palette.ink }]}>
              {item.title}
            </Text>
            {item.author ? (
              <Text numberOfLines={1} style={[styles.author, { color: palette.muted }]}>
                {item.author}
              </Text>
            ) : null}
            <View style={styles.action}>{bookAction(item)}</View>
          </Animated.View>
        )}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerBlock: { gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  back: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  titles: { flex: 1 },
  title: { fontFamily: fonts.display, fontSize: 38, letterSpacing: -1 },
  subtitle: { fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 2 },
  error: { fontFamily: fonts.uiMedium, fontSize: 13 },
  panel: {
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 16,
    gap: 14,
  },
  panelHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' },
  panelTitle: { fontFamily: fonts.display, fontSize: 20 },
  section: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 1.2 },
  shadow: {
    shadowColor: '#1C1A17',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  format: {
    position: 'absolute',
    left: 8,
    bottom: 8,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    opacity: 0.92,
  },
  formatText: { fontFamily: fonts.uiBold, fontSize: 9, letterSpacing: 0.6 },
  bookTitle: { fontFamily: fonts.uiBold, fontSize: 14, marginTop: 10, lineHeight: 18 },
  author: { fontFamily: fonts.ui, fontSize: 12, marginTop: 2 },
  action: { marginTop: 10 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26 },
  emptyText: { fontFamily: fonts.ui, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
