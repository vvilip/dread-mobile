import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown, useReducedMotion } from 'react-native-reanimated';

import type { Book } from '../lib/api/types';
import { borrowedFrom } from '../lib/social';
import { fonts, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { BookCover } from './BookCover';
import { Icon } from './Icon';
import { PressableScale } from './PressableScale';
import { ProgressBar } from './ProgressBar';

type Props = {
  book: Book;
  width: number;
  index: number;
  downloaded: boolean;
  onPress: () => void;
  onInfo: () => void;
};

export function BookCard({ book, width, index, downloaded, onPress, onInfo }: Props) {
  const { palette } = useTheme();
  const reduceMotion = useReducedMotion();
  const percentage = book.progress?.percentage ?? 0;
  const lender = borrowedFrom(book);

  return (
    <Animated.View
      entering={
        reduceMotion
          ? undefined
          : FadeInDown.delay(Math.min(index, 12) * 40)
              .springify()
              .stiffness(spring.stiffness)
              .damping(spring.damping)
      }
      style={{ width }}
    >
      <PressableScale
        onPress={onPress}
        onLongPress={onInfo}
        delayLongPress={350}
        accessibilityRole="button"
        accessibilityLabel={`${book.title}${book.author ? ` by ${book.author}` : ''}`}
      >
        <View style={styles.shadow}>
          <BookCover book={book} width={width} />
          {downloaded ? (
            <View style={[styles.badge, { backgroundColor: palette.surface }]}>
              <Icon name="download" size={10} color={palette.accent} />
            </View>
          ) : null}
          {book.status === 'DONE' ? (
            <View style={[styles.done, { backgroundColor: palette.accent }]}>
              <Icon name="check" size={11} color={palette.accentInk} />
            </View>
          ) : null}
          <Pressable
            onPress={onInfo}
            hitSlop={10}
            accessibilityRole="button"
            accessibilityLabel={`Details for ${book.title}`}
            style={({ pressed }) => [
              styles.info,
              { backgroundColor: palette.surface, transform: [{ scale: pressed ? 0.88 : 1 }] },
            ]}
          >
            <Icon name="info" size={14} color={palette.ink} />
          </Pressable>
          <View style={[styles.format, { backgroundColor: palette.surface }]}>
            <Text style={[styles.formatText, { color: palette.muted }]}>{book.format}</Text>
          </View>
        </View>
        <Text numberOfLines={2} style={[styles.title, { color: palette.ink }]}>
          {book.title}
        </Text>
        {book.author ? (
          <Text numberOfLines={1} style={[styles.author, { color: palette.muted }]}>
            {book.author}
          </Text>
        ) : null}
        {lender ? (
          <View style={styles.lender}>
            <Icon name="users" size={10} color={palette.muted} />
            <Text numberOfLines={1} style={[styles.lenderText, { color: palette.muted }]}>
              from {lender}
            </Text>
          </View>
        ) : null}
        {book.private || book.rating ? (
          <View style={styles.lender}>
            {book.private ? (
              <>
                <Icon name="lock" size={10} color={palette.muted} />
                <Text style={[styles.lenderText, { color: palette.muted }]}>Private</Text>
              </>
            ) : null}
            {book.rating ? (
              <Text
                accessibilityLabel={`Rated ${book.rating} of 5`}
                style={[styles.lenderText, { color: palette.accent }]}
              >
                ★ {book.rating}
              </Text>
            ) : null}
          </View>
        ) : null}
        {percentage > 0 && book.status !== 'DONE' ? (
          <ProgressBar
            value={percentage}
            color={palette.accent}
            track={palette.line}
            style={styles.progress}
          />
        ) : null}
      </PressableScale>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  shadow: {
    shadowColor: '#1C1A17',
    shadowOpacity: 0.16,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
  },
  info: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    opacity: 0.94,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  done: {
    position: 'absolute',
    top: 6,
    left: 6,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    bottom: 8,
    right: 8,
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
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
  title: { fontFamily: fonts.uiBold, fontSize: 14, marginTop: 10, lineHeight: 18 },
  author: { fontFamily: fonts.ui, fontSize: 12, marginTop: 2 },
  lender: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  lenderText: { fontFamily: fonts.uiMedium, fontSize: 11, flexShrink: 1 },
  progress: { marginTop: 8 },
});
