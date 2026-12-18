import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  SlideInLeft,
  SlideInRight,
  useReducedMotion,
} from 'react-native-reanimated';

import type { Book, BookStatus } from '../lib/api/types';
import { progressSummary } from '../lib/labels';
import { statusOf } from '../lib/library';
import { borrowedFrom, loanForBook, returnPrompt } from '../lib/social';
import { useApp } from '../state/app';
import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { BookCover } from './BookCover';
import { Icon } from './Icon';
import { ProgressBar } from './ProgressBar';
import { RatingStars } from './RatingStars';
import { Sheet } from './Sheet';
import { Button, Field, MenuRow, Segmented } from './ui';

type Props = {
  book: Book | null;
  onClose: () => void;
  onRead?: (book: Book) => void;
};

const STATUS_OPTIONS = [
  { value: 'PLANNED', label: 'Planned' },
  { value: 'READING', label: 'Reading' },
  { value: 'DONE', label: 'Done' },
] as const;

function relative(iso: string): string {
  const days = Math.floor((Date.now() - Date.parse(iso)) / 86_400_000);
  if (days <= 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return longDate(iso);
}

function longDate(iso: string): string {
  return new Date(iso).toLocaleDateString(undefined, {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

function formatBytes(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function BookDetails({ book, onClose, onRead }: Props) {
  const app = useApp();
  const live = book ? (app.books.find((b) => b.id === book.id) ?? book) : null;
  return (
    <Sheet visible={book !== null} onClose={onClose}>
      {live ? <DetailsBody key={live.id} book={live} onClose={onClose} onRead={onRead} /> : null}
    </Sheet>
  );
}

function DetailsBody({ book, onClose, onRead }: { book: Book } & Omit<Props, 'book'>) {
  const [editing, setEditing] = useState(false);
  const reduceMotion = useReducedMotion();
  return editing ? (
    <Animated.View key="edit" entering={reduceMotion ? undefined : SlideInRight.duration(200)}>
      <EditForm book={book} onDone={() => setEditing(false)} onDeleted={onClose} />
    </Animated.View>
  ) : (
    <Animated.View key="info" entering={reduceMotion ? undefined : SlideInLeft.duration(200)}>
      <Info book={book} onEdit={() => setEditing(true)} onRead={onRead} onClose={onClose} />
    </Animated.View>
  );
}

function Info({
  book,
  onEdit,
  onRead,
  onClose,
}: {
  book: Book;
  onEdit: () => void;
  onRead?: (book: Book) => void;
  onClose: () => void;
}) {
  const { palette } = useTheme();
  const app = useApp();
  const status = statusOf(book);
  const progress = book.progress;
  const lender = borrowedFrom(book);

  const facts: [string, string][] = [
    ['Progress', progressSummary(book)],
    ...(lender ? ([['Borrowed from', lender]] as [string, string][]) : []),
    ...(progress
      ? ([
          [
            'Last read',
            `${relative(progress.updatedAt)}${progress.device ? ` on ${progress.device}` : ''}`,
          ],
        ] as [string, string][])
      : []),
    ...(status === 'DONE' && book.finishedAt
      ? ([['Finished', longDate(book.finishedAt)]] as [string, string][])
      : []),
    ['Format', book.format],
    ['Size', formatBytes(book.sizeBytes)],
    ['Added', longDate(book.createdAt)],
  ];

  async function changeStatus(next: BookStatus) {
    if (next === status) return;
    void Haptics.selectionAsync();
    const updated = await app.changeStatus(book, next);
    if (updated && next === 'DONE') {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    }
  }

  return (
    <View style={styles.body}>
      <View style={styles.head}>
        <Animated.View
          entering={FadeInDown.springify().stiffness(spring.stiffness).damping(spring.damping)}
          style={styles.cover}
        >
          <BookCover book={book} width={86} />
        </Animated.View>
        <View style={styles.titles}>
          <Text numberOfLines={3} style={[styles.title, { color: palette.ink }]}>
            {book.title}
          </Text>
          {book.author ? (
            <Text numberOfLines={2} style={[styles.author, { color: palette.muted }]}>
              {book.author}
            </Text>
          ) : null}
          <ProgressBar
            value={status === 'DONE' ? 1 : (progress?.percentage ?? 0)}
            color={palette.accent}
            track={palette.line}
            height={4}
          />
        </View>
      </View>

      <Segmented<BookStatus>
        options={STATUS_OPTIONS}
        value={status}
        onChange={(next) => void changeStatus(next)}
      />

      <RatingStars rating={book.rating} onRate={(rating) => void app.patchBook(book, { rating })} />

      <View style={[styles.facts, { borderColor: palette.line }]}>
        {facts.map(([term, value], index) => (
          <Animated.View
            key={term}
            entering={FadeIn.delay(index * 40).duration(200)}
            style={[styles.fact, index === 0 && styles.factWide]}
          >
            <Text style={[styles.term, { color: palette.muted }]}>{term}</Text>
            <Text
              style={[index === 0 ? styles.valueLarge : styles.value, { color: palette.ink }]}
              numberOfLines={2}
            >
              {value}
            </Text>
          </Animated.View>
        ))}
      </View>

      {lender ? null : (
        <Pressable
          accessibilityRole="switch"
          accessibilityLabel="Private"
          accessibilityState={{ checked: book.private ?? false }}
          onPress={() => void app.patchBook(book, { private: !book.private })}
          style={[styles.privacy, { borderColor: palette.line }]}
        >
          <Icon name="lock" size={16} color={palette.muted} />
          <View style={styles.privacyText}>
            <Text style={[styles.privacyLabel, { color: palette.ink }]}>Private</Text>
            <Text style={[styles.privacyHint, { color: palette.muted }]}>
              Friends can’t see or borrow it
            </Text>
          </View>
          <Switch
            importantForAccessibility="no-hide-descendants"
            value={book.private ?? false}
            onValueChange={(value) => void app.patchBook(book, { private: value })}
            trackColor={{ true: palette.accent, false: palette.line }}
            thumbColor={palette.surface}
          />
        </Pressable>
      )}

      <View style={styles.actions}>
        <View style={styles.actionHalf}>
          {lender ? (
            <Button
              label="Return"
              variant="ghost"
              icon="corner-up-left"
              onPress={() => void confirmReturn(book, app, onClose)}
            />
          ) : (
            <Button label="Edit details" variant="ghost" icon="edit-3" onPress={onEdit} />
          )}
        </View>
        {onRead ? (
          <View style={styles.actionHalf}>
            <Button
              label={progress ? 'Continue' : 'Start reading'}
              icon="book-open"
              onPress={() => onRead(book)}
            />
          </View>
        ) : (
          <View style={styles.actionHalf}>
            <Button
              label={status === 'DONE' ? 'Unfinish' : 'Finished'}
              icon={status === 'DONE' ? 'rotate-ccw' : 'check'}
              variant={status === 'DONE' ? 'ghost' : 'primary'}
              onPress={() => void changeStatus(status === 'DONE' ? 'READING' : 'DONE')}
            />
          </View>
        )}
      </View>
      {onRead ? (
        <MenuRow
          icon={status === 'DONE' ? 'rotate-ccw' : 'check-circle'}
          label={status === 'DONE' ? 'Mark as unfinished' : 'Mark as finished'}
          onPress={() => void changeStatus(status === 'DONE' ? 'READING' : 'DONE')}
        />
      ) : null}
      {lender && app.downloaded.has(book.id) ? (
        <MenuRow
          icon="download-cloud"
          label="Remove download"
          onPress={() => app.removeLocal(book)}
        />
      ) : null}
    </View>
  );
}

async function confirmReturn(book: Book, app: ReturnType<typeof useApp>, onClose: () => void) {
  const loans = (await app.refreshSocial()) ?? app.loans;
  if (!loans) {
    Alert.alert('Server not reachable', 'Try returning the book again when you are online.');
    return;
  }
  const loan = loanForBook(book, loans.outgoing);
  if (!loan) {
    Alert.alert('Nothing to return', 'This loan has already ended.');
    void app.refresh();
    return;
  }
  const { title, message } = returnPrompt(loan, app.books);
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Return',
      style: 'destructive',
      onPress: () => {
        onClose();
        void app.endLoan(loan);
      },
    },
  ]);
}

function EditForm({
  book,
  onDone,
  onDeleted,
}: {
  book: Book;
  onDone: () => void;
  onDeleted: () => void;
}) {
  const { palette } = useTheme();
  const app = useApp();
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author ?? '');

  function confirmDelete() {
    Alert.alert(
      'Delete book?',
      `“${book.title}” and its reading progress will be removed from your server.`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: () => {
            onDeleted();
            void app.remove(book);
          },
        },
      ],
    );
  }

  return (
    <Animated.View
      entering={FadeIn.duration(150)}
      exiting={FadeOut.duration(100)}
      style={styles.form}
    >
      <MenuRow icon="chevron-left" label="Details" onPress={onDone} />
      <Field label="TITLE" maxLength={500} value={title} onChangeText={setTitle} />
      <Field
        label="AUTHOR"
        maxLength={500}
        value={author}
        placeholder="Unknown"
        onChangeText={setAuthor}
      />
      <Button
        label="Save"
        disabled={!title.trim()}
        onPress={() => {
          void app.rename(book, title.trim(), author.trim() || null);
          onDone();
        }}
      />
      <View style={[styles.danger, { borderColor: palette.line }]}>
        {app.downloaded.has(book.id) ? (
          <MenuRow
            icon="download-cloud"
            label="Remove download"
            onPress={() => app.removeLocal(book)}
          />
        ) : null}
        <MenuRow icon="trash-2" label="Delete from library" destructive onPress={confirmDelete} />
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  body: { gap: 18 },
  head: { flexDirection: 'row', gap: 18, alignItems: 'flex-end' },
  cover: {
    shadowColor: '#1C1A17',
    shadowOpacity: 0.22,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  titles: { flex: 1, gap: 6 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  author: { fontFamily: fonts.ui, fontSize: 14, marginBottom: 6 },
  facts: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    rowGap: 14,
    borderTopWidth: StyleSheet.hairlineWidth,
    paddingTop: 16,
  },
  fact: { width: '50%', paddingRight: 12 },
  factWide: { width: '100%' },
  term: { fontFamily: fonts.ui, fontSize: 12, marginBottom: 2 },
  value: { fontFamily: fonts.uiMedium, fontSize: 15 },
  valueLarge: { fontFamily: fonts.display, fontSize: 20 },
  privacy: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.card,
    paddingVertical: 10,
    paddingHorizontal: 14,
  },
  privacyText: { flex: 1, gap: 2 },
  privacyLabel: { fontFamily: fonts.uiBold, fontSize: 14 },
  privacyHint: { fontFamily: fonts.ui, fontSize: 12 },
  actions: { flexDirection: 'row', gap: 10 },
  actionHalf: { flex: 1 },
  form: { gap: 14 },
  danger: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 8, borderRadius: radius.sm },
});
