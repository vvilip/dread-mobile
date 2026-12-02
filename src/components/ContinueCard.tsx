import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import type { Book } from '../lib/api/types';
import { progressSummary } from '../lib/labels';
import { fonts, radius } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { BookCover } from './BookCover';
import { PressableScale } from './PressableScale';
import { ProgressBar } from './ProgressBar';

type Props = { book: Book; onPress: () => void };

function relative(iso: string): string {
  const minutes = Math.round((Date.now() - Date.parse(iso)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  const days = Math.round(hours / 24);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function ContinueCard({ book, onPress }: Props) {
  const { palette } = useTheme();
  const progress = book.progress;
  if (!progress) return null;

  return (
    <Animated.View entering={FadeIn.duration(250)}>
      <PressableScale
        onPress={onPress}
        pressedScale={0.97}
        style={[styles.card, { backgroundColor: palette.surface, borderColor: palette.line }]}
        accessibilityRole="button"
        accessibilityLabel={`Continue ${book.title}, ${progressSummary(book)}`}
      >
        <View style={styles.cover}>
          <BookCover book={book} width={104} />
        </View>
        <View style={styles.body}>
          <Text style={[styles.eyebrow, { color: palette.muted }]}>
            Last read {relative(progress.updatedAt)}
            {progress.device ? ` on ${progress.device}` : ''}
          </Text>
          <Text numberOfLines={3} style={[styles.title, { color: palette.ink }]}>
            {book.title}
          </Text>
          {book.author ? (
            <Text numberOfLines={1} style={[styles.meta, { color: palette.muted }]}>
              {book.author}
            </Text>
          ) : null}
          <ProgressBar
            value={progress.percentage}
            color={palette.accent}
            track={palette.line}
            height={4}
            style={styles.bar}
          />
          <Text numberOfLines={1} style={[styles.position, { color: palette.ink }]}>
            {progressSummary(book)}
          </Text>
        </View>
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    padding: 16,
    gap: 18,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'flex-end',
  },
  cover: {
    shadowColor: '#1C1A17',
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 8 },
    elevation: 6,
  },
  body: { flex: 1, gap: 4 },
  eyebrow: { fontFamily: fonts.uiMedium, fontSize: 11 },
  title: { fontFamily: fonts.display, fontSize: 24, lineHeight: 28 },
  meta: { fontFamily: fonts.ui, fontSize: 13 },
  bar: { marginTop: 10, marginBottom: 4 },
  position: { fontFamily: fonts.uiMedium, fontSize: 12 },
});
