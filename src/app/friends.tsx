import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown, FadeOut } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Icon } from '../components/Icon';
import { PillButton, SocialRow } from '../components/SocialRow';
import { Button, Field } from '../components/ui';
import type { ApiClient } from '../lib/api/client';
import type { Friend, Loan } from '../lib/api/types';
import {
  addFriendError,
  errorMessage,
  lentOut,
  loanLabel,
  loanRequests,
  returnPrompt,
} from '../lib/social';
import { useApp } from '../state/app';
import { useToast } from '../state/toast';
import { fonts, radius } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

function confirm(title: string, message: string, action: string, onConfirm: () => void) {
  Alert.alert(title, message, [
    { text: 'Cancel', style: 'cancel' },
    { text: action, style: 'destructive', onPress: onConfirm },
  ]);
}

export default function FriendsScreen() {
  const { palette } = useTheme();
  const app = useApp();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const [username, setUsername] = useState('');
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [reloading, setReloading] = useState(false);
  const { api, refresh, refreshSocial } = app;

  useEffect(() => {
    void refreshSocial();
  }, [refreshSocial]);

  const reload = useCallback(async () => {
    setReloading(true);
    await refresh();
    setReloading(false);
  }, [refresh]);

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
      await refresh();
      setBusy(null);
    }
  }

  async function addFriend() {
    const name = username.trim();
    if (!api || !name) return;
    setAdding(true);
    setAddError(null);
    try {
      const result = await api.addFriend(name);
      setUsername('');
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(
        result.status === 'friends'
          ? `You and ${result.friend.username} are now friends`
          : `Friend request sent to ${result.request.user.username}`,
        'success',
      );
      await refreshSocial();
    } catch (e) {
      setAddError(addFriendError(e));
    } finally {
      setAdding(false);
    }
  }

  function confirmUnfriend(friend: Friend) {
    confirm(
      `Remove ${friend.username}?`,
      'All loans between you end – in both directions.',
      'Remove',
      () => void run(`unfriend:${friend.id}`, (client) => client.unfriend(friend.id)),
    );
  }

  function confirmRevoke(loan: Loan) {
    confirm(
      'Revoke loan?',
      `${loan.borrower.username} loses access to ${loan.book ? `“${loan.book.title}”` : 'your whole library'}.`,
      'Revoke',
      () => void run(loan.id, (client) => client.deleteLoan(loan.id)),
    );
  }

  function confirmReturn(loan: Loan) {
    const { title, message } = returnPrompt(loan, app.books);
    confirm(
      title,
      message,
      'Return',
      () => void run(loan.id, (client) => client.deleteLoan(loan.id)),
    );
  }

  const friends = app.friends;
  const incomingLoans = app.loans?.incoming ?? [];
  const requests = loanRequests(incomingLoans);
  const lent = lentOut(incomingLoans);
  const borrowed = app.loans?.outgoing ?? [];
  const nothing =
    friends !== null &&
    friends.friends.length === 0 &&
    friends.incoming.length === 0 &&
    friends.outgoing.length === 0 &&
    requests.length === 0 &&
    borrowed.length === 0;

  const section = (label: string) => (
    <Text style={[styles.section, { color: palette.muted }]}>{label}</Text>
  );

  return (
    <View style={[styles.root, { backgroundColor: palette.bg }]}>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
          paddingHorizontal: 20,
          gap: 22,
        }}
        refreshControl={
          <RefreshControl
            refreshing={reloading}
            onRefresh={() => void reload()}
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
          <Text style={[styles.title, { color: palette.ink }]}>Friends</Text>
        </View>

        <View
          style={[styles.panel, { backgroundColor: palette.surface, borderColor: palette.line }]}
        >
          <Field
            label="ADD BY USERNAME"
            value={username}
            onChangeText={(text) => {
              setUsername(text);
              setAddError(null);
            }}
            placeholder="Exact username"
            autoCapitalize="none"
            returnKeyType="send"
            onSubmitEditing={() => void addFriend()}
          />
          {addError ? (
            <Animated.Text
              entering={FadeIn.duration(150)}
              exiting={FadeOut.duration(100)}
              style={[styles.error, { color: palette.accent }]}
            >
              {addError}
            </Animated.Text>
          ) : null}
          <Button
            label="Send request"
            icon="user-plus"
            loading={adding}
            disabled={!username.trim()}
            onPress={() => void addFriend()}
          />
        </View>

        {friends && friends.incoming.length > 0 ? (
          <View style={styles.group}>
            {section('FRIEND REQUESTS')}
            {friends.incoming.map((request, index) => (
              <SocialRow
                key={request.id}
                index={index}
                icon="user-plus"
                title={request.user.username}
                meta="wants to be friends"
              >
                <PillButton
                  label="Decline"
                  icon="x"
                  iconOnly
                  disabled={busy !== null}
                  onPress={() =>
                    void run(request.id, (client) => client.deleteFriendRequest(request.id))
                  }
                />
                <PillButton
                  label="Accept"
                  variant="primary"
                  loading={busy === request.id}
                  disabled={busy !== null}
                  onPress={() =>
                    void run(
                      request.id,
                      (client) => client.acceptFriendRequest(request.id),
                      `You and ${request.user.username} are now friends`,
                    )
                  }
                />
              </SocialRow>
            ))}
          </View>
        ) : null}

        {requests.length > 0 ? (
          <View style={styles.group}>
            {section('LOAN REQUESTS')}
            {requests.map((loan, index) => (
              <SocialRow
                key={loan.id}
                index={index}
                icon={loan.book ? 'book' : 'layers'}
                title={loanLabel(loan)}
                meta={`${loan.borrower.username} wants to borrow`}
              >
                <PillButton
                  label="Decline"
                  icon="x"
                  iconOnly
                  disabled={busy !== null}
                  onPress={() => void run(loan.id, (client) => client.deleteLoan(loan.id))}
                />
                <PillButton
                  label="Lend"
                  variant="primary"
                  loading={busy === loan.id}
                  disabled={busy !== null}
                  onPress={() =>
                    void run(
                      loan.id,
                      (client) => client.acceptLoan(loan.id),
                      `${loan.borrower.username} can read ${loan.book ? `“${loan.book.title}”` : 'your library'} now`,
                    )
                  }
                />
              </SocialRow>
            ))}
          </View>
        ) : null}

        {borrowed.length > 0 ? (
          <View style={styles.group}>
            {section('BORROWED')}
            {borrowed.map((loan, index) => (
              <SocialRow
                key={loan.id}
                index={index}
                icon={loan.book ? 'book' : 'layers'}
                title={loanLabel(loan)}
                meta={`from ${loan.owner.username}${loan.status === 'PENDING' ? ' · requested' : ''}`}
              >
                {loan.status === 'PENDING' ? (
                  <PillButton
                    label="Withdraw"
                    loading={busy === loan.id}
                    disabled={busy !== null}
                    onPress={() => void run(loan.id, (client) => client.deleteLoan(loan.id))}
                  />
                ) : (
                  <PillButton
                    label="Return"
                    icon="corner-up-left"
                    loading={busy === loan.id}
                    disabled={busy !== null}
                    onPress={() => confirmReturn(loan)}
                  />
                )}
              </SocialRow>
            ))}
          </View>
        ) : null}

        {lent.length > 0 ? (
          <View style={styles.group}>
            {section('LENT OUT')}
            {lent.map((loan, index) => (
              <SocialRow
                key={loan.id}
                index={index}
                icon={loan.book ? 'book' : 'layers'}
                title={loanLabel(loan)}
                meta={`to ${loan.borrower.username}`}
              >
                <PillButton
                  label="Revoke"
                  loading={busy === loan.id}
                  disabled={busy !== null}
                  onPress={() => confirmRevoke(loan)}
                />
              </SocialRow>
            ))}
          </View>
        ) : null}

        {friends && friends.outgoing.length > 0 ? (
          <View style={styles.group}>
            {section('SENT REQUESTS')}
            {friends.outgoing.map((request, index) => (
              <SocialRow
                key={request.id}
                index={index}
                icon="clock"
                title={request.user.username}
                meta="waiting for an answer"
              >
                <PillButton
                  label="Withdraw"
                  loading={busy === request.id}
                  disabled={busy !== null}
                  onPress={() =>
                    void run(request.id, (client) => client.deleteFriendRequest(request.id))
                  }
                />
              </SocialRow>
            ))}
          </View>
        ) : null}

        {friends && friends.friends.length > 0 ? (
          <View style={styles.group}>
            {section('FRIENDS')}
            {friends.friends.map((friend, index) => (
              <SocialRow
                key={friend.id}
                index={index}
                icon="user"
                title={friend.username}
                meta="Browse library"
                onPress={() =>
                  router.push({
                    pathname: '/friends/[id]',
                    params: { id: friend.id, username: friend.username },
                  })
                }
              >
                <PillButton
                  label={`Remove ${friend.username}`}
                  icon="user-x"
                  iconOnly
                  loading={busy === `unfriend:${friend.id}`}
                  disabled={busy !== null}
                  onPress={() => confirmUnfriend(friend)}
                />
                <Icon name="chevron-right" size={18} color={palette.muted} />
              </SocialRow>
            ))}
          </View>
        ) : null}

        {nothing ? (
          <Animated.View entering={FadeInDown.duration(250)} style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: palette.ink }]}>No friends yet</Text>
            <Text style={[styles.emptyText, { color: palette.muted }]}>
              Add someone by their exact username. Once they accept, you can borrow each other’s
              books – everyone keeps their own progress.
            </Text>
          </Animated.View>
        ) : null}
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
    gap: 12,
  },
  error: { fontFamily: fonts.uiMedium, fontSize: 13 },
  group: { gap: 4 },
  section: { fontFamily: fonts.uiBold, fontSize: 11, letterSpacing: 1.2, marginBottom: 4 },
  empty: { alignItems: 'center', gap: 12, paddingTop: 24, paddingHorizontal: 24 },
  emptyTitle: { fontFamily: fonts.display, fontSize: 26 },
  emptyText: { fontFamily: fonts.ui, fontSize: 15, textAlign: 'center', lineHeight: 22 },
});
