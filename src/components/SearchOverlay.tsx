import { BlurView } from 'expo-blur';
import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useState } from 'react';
import {
  FlatList,
  Keyboard,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useReducedMotion,
  ZoomIn,
  ZoomOut,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Book } from '../lib/api/types';
import { highlightParts } from '../lib/labels';
import { filterBooks, sortBooks } from '../lib/library';
import { fonts, radius, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { BookCover } from './BookCover';
import { Icon } from './Icon';

type Props = {
  visible: boolean;
  books: readonly Book[];
  onClose: () => void;
  onOpen: (book: Book) => void;
};

const MAX_RESULTS = 8;

function Highlighted({
  text,
  query,
  color,
  accent,
  style,
}: {
  text: string;
  query: string;
  color: string;
  accent: string;
  style: object;
}) {
  return (
    <Text numberOfLines={1} style={[style, { color }]}>
      {highlightParts(text, query).map((part, index) => (
        <Text
          key={index}
          style={part.match ? { color: accent, fontFamily: fonts.uiBold } : undefined}
        >
          {part.text}
        </Text>
      ))}
    </Text>
  );
}

export function SearchOverlay({ visible, books, onClose, onOpen }: Props) {
  function close() {
    Keyboard.dismiss();
    onClose();
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      onRequestClose={close}
      statusBarTranslucent
    >
      {visible ? <Overlay books={books} onClose={close} onOpen={onOpen} /> : null}
    </Modal>
  );
}

function Overlay({ books, onClose, onOpen }: Omit<Props, 'visible'>) {
  const { palette, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduceMotion = useReducedMotion();
  const [query, setQuery] = useState('');

  useEffect(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  }, []);

  const results = useMemo(
    () => (query.trim() ? filterBooks(books, query) : sortBooks(books)).slice(0, MAX_RESULTS),
    [books, query],
  );

  const close = onClose;

  return (
    <View style={styles.root}>
      <Animated.View
        entering={FadeIn.duration(220)}
        exiting={FadeOut.duration(160)}
        style={StyleSheet.absoluteFill}
      >
        <BlurView
          intensity={40}
          tint={scheme === 'dark' ? 'dark' : 'light'}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
        <Pressable
          style={[StyleSheet.absoluteFill, { backgroundColor: `${palette.bg}88` }]}
          onPress={close}
          accessibilityLabel="Close search"
        />
      </Animated.View>

      <Animated.View
        entering={
          reduceMotion
            ? FadeIn.duration(150)
            : ZoomIn.springify().stiffness(spring.stiffness).damping(spring.damping)
        }
        exiting={reduceMotion ? FadeOut.duration(120) : ZoomOut.duration(160)}
        style={[
          styles.panel,
          {
            marginTop: insets.top + 56,
            backgroundColor: palette.surface,
            borderColor: palette.line,
          },
        ]}
        accessibilityViewIsModal
      >
        <View style={[styles.field, { borderColor: palette.line }]}>
          <Animated.View entering={reduceMotion ? undefined : ZoomIn.delay(80).springify()}>
            <Icon name="search" size={22} color={palette.accent} />
          </Animated.View>
          <TextInput
            autoFocus
            value={query}
            onChangeText={setQuery}
            placeholder="Search your library"
            placeholderTextColor={palette.muted}
            style={[styles.input, { color: palette.ink }]}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
            accessibilityLabel="Search books"
            onSubmitEditing={() => results[0] && onOpen(results[0])}
          />
          <Pressable onPress={close} hitSlop={10} accessibilityLabel="Close search">
            <Icon name="x" size={20} color={palette.muted} />
          </Pressable>
        </View>

        <Text style={[styles.section, { color: palette.muted }]}>
          {query.trim() ? 'RESULTS' : 'RECENTLY READ'}
        </Text>

        {results.length === 0 ? (
          <Animated.Text
            entering={FadeInDown.duration(200)}
            style={[styles.empty, { color: palette.muted }]}
          >
            Nothing matches “{query.trim()}”
          </Animated.Text>
        ) : (
          <FlatList
            data={results}
            keyExtractor={(b) => b.id}
            keyboardShouldPersistTaps="handled"
            style={styles.list}
            renderItem={({ item, index }) => (
              <Animated.View
                entering={
                  reduceMotion
                    ? undefined
                    : FadeInDown.delay(index * 30)
                        .springify()
                        .stiffness(spring.stiffness)
                        .damping(spring.damping)
                }
              >
                <Pressable
                  onPress={() => {
                    void Haptics.selectionAsync();
                    onOpen(item);
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={`Open ${item.title}`}
                  style={({ pressed }) => [
                    styles.row,
                    pressed && { backgroundColor: `${palette.accent}1C` },
                  ]}
                >
                  <BookCover book={item} width={34} />
                  <View style={styles.rowText}>
                    <Highlighted
                      text={item.title}
                      query={query}
                      color={palette.ink}
                      accent={palette.accent}
                      style={styles.rowTitle}
                    />
                    {item.author ? (
                      <Highlighted
                        text={item.author}
                        query={query}
                        color={palette.muted}
                        accent={palette.accent}
                        style={styles.rowAuthor}
                      />
                    ) : null}
                  </View>
                  <Text style={[styles.meta, { color: palette.muted }]}>
                    {item.progress
                      ? `${Math.round(item.progress.percentage * 100)}%`
                      : item.format.toLowerCase()}
                  </Text>
                </Pressable>
              </Animated.View>
            )}
          />
        )}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', paddingHorizontal: 16 },
  panel: {
    width: '100%',
    maxWidth: 560,
    maxHeight: '70%',
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    shadowColor: '#1C1A17',
    shadowOpacity: 0.3,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 18 },
    elevation: 16,
  },
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    height: 64,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, fontFamily: fonts.display, fontSize: 21, height: '100%' },
  section: {
    fontFamily: fonts.uiBold,
    fontSize: 11,
    letterSpacing: 1.2,
    paddingHorizontal: 18,
    paddingTop: 14,
    paddingBottom: 6,
  },
  list: { paddingHorizontal: 8, paddingBottom: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: radius.card,
  },
  rowText: { flex: 1, gap: 1 },
  rowTitle: { fontFamily: fonts.uiMedium, fontSize: 15 },
  rowAuthor: { fontFamily: fonts.ui, fontSize: 13 },
  meta: { fontFamily: fonts.uiMedium, fontSize: 12 },
  empty: { fontFamily: fonts.ui, fontSize: 15, textAlign: 'center', padding: 28 },
});
