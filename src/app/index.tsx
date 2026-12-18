import { router, useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useState } from 'react';
import {
  FlatList,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut, ZoomIn, ZoomOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { BookCard } from '../components/BookCard';
import { BookDetails } from '../components/BookDetails';
import { ContinueCard } from '../components/ContinueCard';
import { Icon } from '../components/Icon';
import { PressableScale } from '../components/PressableScale';
import { ProgressBar } from '../components/ProgressBar';
import { SearchOverlay } from '../components/SearchOverlay';
import { ShelfTabs } from '../components/ShelfTabs';
import { Sheet } from '../components/Sheet';
import { Button, MenuRow, Segmented } from '../components/ui';
import type { Book } from '../lib/api/types';
import {
  continueReading,
  defaultShelf,
  filterByShelf,
  LIBRARY_SORTS,
  sortLibrary,
  shelfCounts,
  type Shelf,
} from '../lib/library';
import { pendingBadgeCount } from '../lib/social';
import { useApp } from '../state/app';
import { useLibrarySort } from '../state/librarySort';
import { fonts, radius, spring, type ThemePreference } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

const GAP = 18;
const PADDING = 20;
const MIN_CARD = 140;

const SHELF_HEADINGS: Record<Shelf, string> = {
  all: 'ALL BOOKS',
  READING: 'READING NOW',
  PLANNED: 'UP NEXT',
  DONE: 'FINISHED',
};

const SHELF_EMPTY: Record<Shelf, { title: string; text: string }> = {
  all: { title: 'Your shelf is empty', text: '' },
  READING: { title: 'Nothing in progress', text: 'Open a book and it lands here.' },
  PLANNED: { title: 'No plans yet', text: 'New books start here until you open them.' },
  DONE: { title: 'Nothing finished yet', text: 'Mark a book as finished in its details.' },
};

function openBook(book: Book) {
  router.push({ pathname: '/reader/[id]', params: { id: book.id } });
}

export default function LibraryScreen() {
  const { palette, preference, setPreference } = useTheme();
  const app = useApp();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [chosenShelf, setShelf] = useState<Shelf | null>(null);
  const shelf = chosenShelf ?? defaultShelf(app.books);
  const uploadBook = async () => {
    if (await app.upload()) setShelf('all');
  };
  const [details, setDetails] = useState<Book | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [sort, setSort] = useLibrarySort();

  const { refreshSocial } = app;
  useFocusEffect(
    useCallback(() => {
      void refreshSocial();
    }, [refreshSocial]),
  );
  const badge = pendingBadgeCount(app.friends, app.loans);

  const columns = Math.max(2, Math.floor((width - PADDING * 2 + GAP) / (MIN_CARD + GAP)));
  const cardWidth = (width - PADDING * 2 - GAP * (columns - 1)) / columns;

  const visible = useMemo(
    () => sortLibrary(filterByShelf(app.books, shelf), sort),
    [app.books, shelf, sort],
  );
  const sortLabel = LIBRARY_SORTS.find((option) => option.value === sort)?.label ?? '';
  const counts = useMemo(() => shelfCounts(app.books), [app.books]);
  const current = useMemo(
    () => (shelf === 'all' || shelf === 'READING' ? continueReading(app.books) : null),
    [app.books, shelf],
  );

  const iconButton = [
    styles.iconButton,
    { backgroundColor: palette.surface, borderColor: palette.line },
  ];

  const header = (
    <View style={styles.headerBlock}>
      <View style={styles.titleRow}>
        <View style={styles.titleBox}>
          <Text
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
            style={[styles.title, { color: palette.ink }]}
          >
            Library
          </Text>
          <Text style={[styles.subtitle, { color: palette.muted }]}>
            {app.books.length} {app.books.length === 1 ? 'book' : 'books'}
            {app.online ? '' : ' · offline'}
          </Text>
        </View>
        <View style={styles.actions}>
          <PressableScale
            onPress={() => setSearchOpen(true)}
            accessibilityLabel="Search books"
            style={iconButton}
          >
            <Icon name="search" size={19} color={palette.ink} />
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/friends')}
            accessibilityLabel={badge > 0 ? `Friends, ${badge} pending` : 'Friends'}
            style={iconButton}
          >
            <Icon name="users" size={19} color={palette.ink} />
            {badge > 0 ? (
              <Animated.View
                entering={ZoomIn.springify().stiffness(spring.stiffness).damping(spring.damping)}
                exiting={ZoomOut.duration(150)}
                style={[styles.badge, { backgroundColor: palette.accent, borderColor: palette.bg }]}
              >
                <Text style={[styles.badgeText, { color: palette.accentInk }]}>
                  {badge > 9 ? '9+' : badge}
                </Text>
              </Animated.View>
            ) : null}
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/quotes')}
            accessibilityLabel="Quotes"
            style={iconButton}
          >
            <Icon name="bookmark" size={19} color={palette.ink} />
          </PressableScale>
          <PressableScale
            onPress={() => router.push('/stats')}
            accessibilityLabel="Reading statistics"
            style={iconButton}
          >
            <Icon name="bar-chart-2" size={19} color={palette.ink} />
          </PressableScale>
          <PressableScale
            onPress={() => setSettingsOpen(true)}
            accessibilityLabel="Settings"
            style={iconButton}
          >
            <Icon name="settings" size={19} color={palette.ink} />
          </PressableScale>
        </View>
      </View>

      {!app.online ? (
        <Animated.View
          entering={FadeInDown.duration(200)}
          exiting={FadeOut.duration(150)}
          style={[styles.banner, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Icon name="wifi-off" size={15} color={palette.muted} />
          <Text style={[styles.bannerText, { color: palette.muted }]}>
            Offline – downloaded books still open, progress syncs later.
          </Text>
        </Animated.View>
      ) : null}

      {app.books.length > 0 ? (
        <ShelfTabs value={shelf} counts={counts} onChange={setShelf} />
      ) : null}

      {current ? <ContinueCard book={current} onPress={() => openBook(current)} /> : null}

      {visible.length > 0 ? (
        <View style={styles.sectionRow}>
          <Text style={[styles.section, { color: palette.muted }]}>{SHELF_HEADINGS[shelf]}</Text>
          <PressableScale
            onPress={() => setSortOpen(true)}
            accessibilityLabel={`Sort by ${sortLabel}`}
            style={[
              styles.sortChip,
              { backgroundColor: palette.surface, borderColor: palette.line },
            ]}
          >
            <Icon name="list" size={13} color={palette.muted} />
            <Text style={[styles.sortText, { color: palette.ink }]}>{sortLabel}</Text>
          </PressableScale>
        </View>
      ) : null}
    </View>
  );

  const emptyShelf = app.books.length > 0;
  const empty = (
    <Animated.View entering={FadeIn.duration(250)} style={styles.empty}>
      <Text style={[styles.emptyTitle, { color: palette.ink }]}>
        {emptyShelf ? SHELF_EMPTY[shelf].title : 'Your shelf is empty'}
      </Text>
      <Text style={[styles.emptyText, { color: palette.muted }]}>
        {emptyShelf
          ? SHELF_EMPTY[shelf].text
          : 'Add a PDF or EPUB – it syncs to your server and every device you sign in on.'}
      </Text>
      {emptyShelf ? null : (
        <Button label="Add a book" icon="plus" onPress={() => void uploadBook()} />
      )}
    </Animated.View>
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <FlatList
        key={columns}
        data={visible}
        keyExtractor={(b) => b.id}
        numColumns={columns}
        columnWrapperStyle={{ gap: GAP }}
        contentContainerStyle={{
          paddingHorizontal: PADDING,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 110,
          gap: 26,
        }}
        ListHeaderComponent={header}
        ListEmptyComponent={app.refreshing && app.books.length === 0 ? undefined : empty}
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={app.refreshing}
            onRefresh={() => void app.refresh()}
            tintColor={palette.accent}
            colors={[palette.accent]}
          />
        }
        renderItem={({ item, index }) => (
          <BookCard
            book={item}
            width={cardWidth}
            index={index}
            downloaded={app.downloaded.has(item.id)}
            onPress={() => openBook(item)}
            onInfo={() => setDetails(item)}
          />
        )}
      />

      {app.uploading !== null ? (
        <Animated.View
          entering={FadeInDown.springify().stiffness(spring.stiffness).damping(spring.damping)}
          exiting={FadeOut.duration(150)}
          style={[styles.uploadPill, { backgroundColor: palette.ink, bottom: insets.bottom + 24 }]}
        >
          <Text style={[styles.uploadText, { color: palette.bg }]}>
            Uploading… {Math.round(app.uploading * 100)}%
          </Text>
          <ProgressBar value={app.uploading} color={palette.accent} track="#FFFFFF30" height={3} />
        </Animated.View>
      ) : (
        <Animated.View
          entering={ZoomIn.springify().stiffness(spring.stiffness).damping(spring.damping)}
          exiting={ZoomOut.duration(150)}
          style={[styles.fabWrap, { bottom: insets.bottom + 24 }]}
        >
          <PressableScale
            onPress={() => void uploadBook()}
            pressedScale={0.9}
            accessibilityLabel="Add a book"
            style={[styles.fab, { backgroundColor: palette.accent }]}
          >
            <Icon name="plus" size={26} color={palette.accentInk} />
          </PressableScale>
        </Animated.View>
      )}

      <BookDetails
        book={details}
        onClose={() => setDetails(null)}
        onRead={(book) => {
          setDetails(null);
          openBook(book);
        }}
      />

      <SearchOverlay
        visible={searchOpen}
        books={app.books}
        onClose={() => setSearchOpen(false)}
        onOpen={(book) => {
          setSearchOpen(false);
          openBook(book);
        }}
      />

      <Sheet visible={sortOpen} onClose={() => setSortOpen(false)}>
        <View style={styles.sheetForm}>
          <Text style={[styles.sheetTitle, { color: palette.ink }]}>Sort by</Text>
          {LIBRARY_SORTS.map((option) => (
            <PressableScale
              key={option.value}
              accessibilityRole="radio"
              accessibilityState={{ checked: option.value === sort }}
              onPress={() => {
                setSort(option.value);
                setSortOpen(false);
              }}
              style={[styles.sortRow, { borderColor: palette.line }]}
            >
              <Text style={[styles.sortRowText, { color: palette.ink }]}>{option.label}</Text>
              {option.value === sort ? (
                <Icon name="check" size={18} color={palette.accent} />
              ) : null}
            </PressableScale>
          ))}
        </View>
      </Sheet>

      <Sheet visible={settingsOpen} onClose={() => setSettingsOpen(false)}>
        <View style={styles.sheetForm}>
          <Text style={[styles.sheetTitle, { color: palette.ink }]}>Settings</Text>
          <Text style={[styles.section, { color: palette.muted }]}>APPEARANCE</Text>
          <Segmented<ThemePreference>
            options={[
              { value: 'system', label: 'System' },
              { value: 'light', label: 'Light' },
              { value: 'dark', label: 'Dark' },
            ]}
            value={preference}
            onChange={setPreference}
          />
          <MenuRow
            icon="bar-chart-2"
            label="Reading statistics"
            onPress={() => {
              setSettingsOpen(false);
              router.push('/stats');
            }}
          />
          <Text style={[styles.section, { color: palette.muted }]}>ACCOUNT</Text>
          <View style={[styles.account, { borderColor: palette.line }]}>
            <Text style={[styles.accountName, { color: palette.ink }]}>
              {app.session?.user.username}
            </Text>
            <Text style={[styles.accountServer, { color: palette.muted }]}>
              {app.session?.serverUrl}
            </Text>
          </View>
          <Button
            label="Sign out"
            variant="ghost"
            icon="log-out"
            onPress={() => {
              setSettingsOpen(false);
              void app.signOut();
            }}
          />
        </View>
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  headerBlock: { gap: 18 },
  titleRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-end' },
  titleBox: { flexShrink: 1 },
  actions: { flexDirection: 'row', gap: 8 },
  title: { fontFamily: fonts.display, fontSize: 38, letterSpacing: -1 },
  subtitle: { fontFamily: fonts.uiMedium, fontSize: 13, marginTop: 2 },
  iconButton: {
    width: 42,
    height: 42,
    borderRadius: 21,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  badge: {
    position: 'absolute',
    top: -4,
    right: -4,
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 4,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { fontFamily: fonts.uiBold, fontSize: 10 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    padding: 12,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  bannerText: { fontFamily: fonts.ui, fontSize: 13, flex: 1 },
  section: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 1.2 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 30,
    paddingHorizontal: 12,
    borderRadius: radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sortText: { fontFamily: fonts.uiMedium, fontSize: 12 },
  sortRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sortRowText: { fontFamily: fonts.uiMedium, fontSize: 16 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 48, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26 },
  emptyText: {
    fontFamily: fonts.ui,
    fontSize: 15,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 8,
  },
  fabWrap: { position: 'absolute', right: 24 },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#E4572E',
    shadowOpacity: 0.4,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  uploadPill: {
    position: 'absolute',
    alignSelf: 'center',
    width: 220,
    borderRadius: radius.card,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
  },
  uploadText: { fontFamily: fonts.uiMedium, fontSize: 13 },
  sheetTitle: { fontFamily: fonts.display, fontSize: 22, marginBottom: 8 },
  sheetForm: { gap: 14 },
  account: { borderWidth: 1, borderRadius: radius.card, padding: 14, gap: 2 },
  accountName: { fontFamily: fonts.uiBold, fontSize: 15 },
  accountServer: { fontFamily: fonts.ui, fontSize: 13 },
});
