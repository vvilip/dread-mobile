import { Image } from 'expo-image';
import { useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Book } from '../lib/api/types';
import { coverPalette, initials } from '../lib/covers';
import { useApp } from '../state/app';
import { fonts, radius } from '../theme/tokens';

export type CoverBook = Pick<Book, 'id' | 'title' | 'author' | 'hasCover'> & {
  updatedAt?: string;
};

type Props = {
  book: CoverBook;
  width: number;
  style?: StyleProp<ViewStyle>;
};

export const COVER_RATIO = 1.5;

export function BookCover({ book, width, style }: Props) {
  const { api } = useApp();
  const [failed, setFailed] = useState(false);
  const height = width * COVER_RATIO;
  const palette = coverPalette(book.title);
  const showImage = book.hasCover && api && !failed;

  return (
    <View style={[styles.frame, { width, height }, style]}>
      {showImage ? (
        <Image
          source={{
            uri: api.coverUrl(book.id),
            headers: api.authHeaders(),
            cacheKey: book.updatedAt ? `${book.id}-${book.updatedAt}` : book.id,
          }}
          cachePolicy="disk"
          contentFit="cover"
          transition={200}
          style={StyleSheet.absoluteFill}
          onError={() => setFailed(true)}
        />
      ) : (
        <View style={[StyleSheet.absoluteFill, styles.generated, { backgroundColor: palette.bg }]}>
          <View style={[styles.rule, { backgroundColor: palette.accent }]} />
          <Text
            numberOfLines={4}
            style={[styles.title, { color: palette.ink, fontSize: Math.max(12, width * 0.12) }]}
          >
            {book.title}
          </Text>
          {book.author ? (
            <Text
              numberOfLines={2}
              style={[
                styles.author,
                { color: palette.accent, fontSize: Math.max(9, width * 0.075) },
              ]}
            >
              {book.author}
            </Text>
          ) : null}
          <Text style={[styles.monogram, { color: palette.accent, fontSize: width * 0.38 }]}>
            {initials(book.title)}
          </Text>
        </View>
      )}
      <View style={styles.spine} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    borderRadius: radius.sm,
    overflow: 'hidden',
    backgroundColor: '#00000010',
  },
  generated: {
    padding: '10%',
    justifyContent: 'flex-start',
  },
  rule: { width: 22, height: 3, borderRadius: 2, marginBottom: 10 },
  title: { fontFamily: fonts.display, lineHeight: undefined },
  author: { fontFamily: fonts.uiMedium, marginTop: 6 },
  monogram: {
    position: 'absolute',
    right: '-6%',
    bottom: '-8%',
    fontFamily: fonts.displayItalic,
    opacity: 0.25,
  },
  spine: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 3,
    backgroundColor: '#00000018',
  },
});
