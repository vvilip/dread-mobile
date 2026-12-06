import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';

import type { Quote } from '../lib/api/types';
import { quoteMeta, shareText } from '../lib/quotes';
import { errorMessage } from '../lib/social';
import { useApp } from '../state/app';
import { useToast } from '../state/toast';
import { fonts } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';
import { Icon } from './Icon';
import { Sheet } from './Sheet';
import { Button, Field, MenuRow } from './ui';

type Props = {
  quote: Quote | null;
  onClose: () => void;
  onChange: (quote: Quote) => void;
  onDelete: (id: string) => void;
  onOpen?: (quote: Quote) => void;
};

export function QuoteSheet({ quote, onClose, onChange, onDelete, onOpen }: Props) {
  return (
    <Sheet visible={quote !== null} onClose={onClose}>
      {quote ? (
        <QuoteBody
          key={quote.id}
          quote={quote}
          onClose={onClose}
          onChange={onChange}
          onDelete={onDelete}
          onOpen={onOpen}
        />
      ) : null}
    </Sheet>
  );
}

function QuoteBody({ quote, onClose, onChange, onDelete, onOpen }: Props & { quote: Quote }) {
  const { palette } = useTheme();
  const { api } = useApp();
  const toast = useToast();
  const [note, setNote] = useState(quote.note ?? '');
  const [saving, setSaving] = useState(false);
  const dirty = note.trim() !== (quote.note ?? '');

  async function saveNote() {
    if (!api) return;
    setSaving(true);
    try {
      const updated = await api.updateQuoteNote(quote.id, note.trim());
      onChange(updated);
      setNote(updated.note ?? '');
      toast('Note saved', 'success');
    } catch (e) {
      toast(errorMessage(e), 'error');
    } finally {
      setSaving(false);
    }
  }

  async function copy() {
    await Clipboard.setStringAsync(quote.text);
    void Haptics.selectionAsync();
    toast('Quote copied');
  }

  function share() {
    void Share.share({ message: shareText(quote) }).catch(() => {});
  }

  function confirmDelete() {
    Alert.alert('Delete quote?', 'The highlight disappears from the book, too.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (!api) return;
          api
            .deleteQuote(quote.id)
            .then(() => {
              onDelete(quote.id);
              onClose();
              toast('Quote deleted');
            })
            .catch((e: unknown) => toast(errorMessage(e), 'error'));
        },
      },
    ]);
  }

  return (
    <View style={styles.root}>
      <ScrollView style={styles.textBox} contentContainerStyle={styles.textContent}>
        <Text selectable style={[styles.text, { color: palette.ink }]}>
          “{quote.text}”
        </Text>
      </ScrollView>
      <Text numberOfLines={2} style={[styles.meta, { color: palette.muted }]}>
        {quote.bookAuthor ? `${quote.bookTitle} – ${quote.bookAuthor}` : quote.bookTitle} ·{' '}
        {quoteMeta(quote)}
      </Text>
      <Field
        label="NOTE"
        value={note}
        onChangeText={setNote}
        placeholder="Add a private note"
        multiline
        maxLength={1000}
        style={styles.note}
      />
      {dirty ? (
        <Button label="Save note" icon="check" loading={saving} onPress={() => void saveNote()} />
      ) : null}
      <View>
        {onOpen ? (
          quote.readable && quote.bookId ? (
            <MenuRow icon="book-open" label="Open in book" onPress={() => onOpen(quote)} />
          ) : (
            <View style={styles.unavailable}>
              <Icon name="book" size={19} color={palette.muted} />
              <Text style={[styles.unavailableText, { color: palette.muted }]}>
                Book no longer available
              </Text>
            </View>
          )
        ) : null}
        <MenuRow icon="copy" label="Copy" onPress={() => void copy()} />
        <MenuRow icon="share" label="Share" onPress={share} />
        <MenuRow icon="trash-2" label="Delete quote" destructive onPress={confirmDelete} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: 12 },
  textBox: { maxHeight: 220 },
  textContent: { paddingVertical: 2 },
  text: { fontFamily: fonts.displayItalic, fontSize: 19, lineHeight: 27 },
  meta: { fontFamily: fonts.ui, fontSize: 12 },
  note: { height: 84, paddingTop: 12, textAlignVertical: 'top' },
  unavailable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingVertical: 14,
    paddingHorizontal: 8,
  },
  unavailableText: { fontFamily: fonts.uiMedium, fontSize: 16 },
});
