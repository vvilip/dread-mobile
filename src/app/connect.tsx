import { useEffect, useRef, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  type ScrollViewInstance,
  type TextInputInstance,
  View,
} from 'react-native';
import Animated, { FadeIn, FadeInDown, LinearTransition } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Button, Field, Segmented } from '../components/ui';
import { ApiError, createApiClient, NetworkError } from '../lib/api/client';
import type { ServerInfo } from '../lib/api/types';
import { registrationHint } from '../lib/labels';
import { DEFAULT_SERVER_URL, normalizeServerUrl } from '../lib/serverUrl';
import { lastServerUrl } from '../lib/storage/session';
import { useApp } from '../state/app';
import { useToast } from '../state/toast';
import { fonts, spring } from '../theme/tokens';
import { useTheme } from '../theme/ThemeProvider';

type Mode = 'login' | 'register';

function describeError(e: unknown): string {
  if (e instanceof NetworkError) return 'Could not reach the server';
  if (e instanceof ApiError) {
    if (e.status === 401) return 'Wrong username or password';
    if (e.status === 403) return 'Registration is closed on this server';
    if (e.status === 409) return 'That username is taken';
    return e.message;
  }
  return e instanceof Error ? e.message : 'Something went wrong';
}

const springLayout = LinearTransition.springify()
  .stiffness(spring.stiffness)
  .damping(spring.damping);

export default function ConnectScreen() {
  const { palette } = useTheme();
  const { signIn } = useApp();
  const toast = useToast();
  const [serverInput, setServerInput] = useState(DEFAULT_SERVER_URL);
  const [server, setServer] = useState<{ url: string; info: ServerInfo } | null>(null);
  const [mode, setMode] = useState<Mode>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [inviteCode, setInviteCode] = useState('');
  const [busy, setBusy] = useState(false);
  const passwordRef = useRef<TextInputInstance>(null);
  const scrollRef = useRef<ScrollViewInstance>(null);

  useEffect(() => {
    void lastServerUrl().then((url) => url && setServerInput(url));
  }, []);

  async function checkServer() {
    setBusy(true);
    try {
      const url = normalizeServerUrl(serverInput);
      const info = await createApiClient({ baseUrl: url, getToken: () => null }).info();
      if (info.name !== 'dread') throw new Error('This does not look like a dread server');
      setServer({ url, info });
      setServerInput(url);
      setMode(info.registrationOpen ? 'register' : 'login');
    } catch (e) {
      toast(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  async function authenticate() {
    if (!server) return;
    setBusy(true);
    try {
      const api = createApiClient({ baseUrl: server.url, getToken: () => null });
      const auth =
        mode === 'login'
          ? await api.login(username.trim(), password)
          : await api.register(
              username.trim(),
              password,
              server?.info.registrationRequiresCode ? inviteCode.trim() : undefined,
            );
      await signIn(server.url, auth);
    } catch (e) {
      toast(describeError(e), 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={[styles.root, { backgroundColor: palette.bg }]}>
      <KeyboardAvoidingView
        behavior="padding"
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 12}
        style={styles.root}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="interactive"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
        >
          <Animated.View entering={FadeInDown.duration(250)} style={styles.hero}>
            <Text style={[styles.brand, { color: palette.ink }]}>
              dread<Text style={{ color: palette.accent }}>.</Text>
            </Text>
            <Text style={[styles.tagline, { color: palette.muted }]}>
              Your library, your server. Pick up exactly where you left off – on every device.
            </Text>
          </Animated.View>

          <Animated.View layout={springLayout} style={styles.form}>
            <Field
              label="SERVER"
              value={serverInput}
              onChangeText={(text) => {
                setServerInput(text);
                if (server) setServer(null);
              }}
              placeholder="books.example.org or 192.168.1.20:8080"
              autoCapitalize="none"
              keyboardType="url"
              returnKeyType="next"
              onSubmitEditing={() => void checkServer()}
              editable={!busy}
            />

            {server ? (
              <Animated.View
                entering={FadeIn.duration(250)}
                layout={springLayout}
                style={styles.form}
              >
                <View style={styles.connected}>
                  <View style={[styles.dot, { backgroundColor: '#3FA36B' }]} />
                  <Text style={[styles.connectedText, { color: palette.muted }]}>
                    Connected · dread {server.info.version}
                  </Text>
                </View>
                {server.info.registrationOpen ? (
                  <Segmented
                    options={[
                      { value: 'login', label: 'Sign in' },
                      { value: 'register', label: 'Create account' },
                    ]}
                    value={mode}
                    onChange={setMode}
                  />
                ) : (
                  <Text style={[styles.hint, styles.closed, { color: palette.muted }]}>
                    {registrationHint(false)}
                  </Text>
                )}
                <Field
                  label="USERNAME"
                  value={username}
                  onChangeText={setUsername}
                  autoCapitalize="none"
                  textContentType="username"
                  autoComplete="username"
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
                <Field
                  ref={passwordRef}
                  label="PASSWORD"
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry
                  textContentType={mode === 'login' ? 'password' : 'newPassword'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  returnKeyType="go"
                  onSubmitEditing={() => void authenticate()}
                  onFocus={() =>
                    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)
                  }
                />
                {mode === 'register' && server.info.registrationRequiresCode ? (
                  <Field
                    label="INVITE CODE"
                    value={inviteCode}
                    onChangeText={setInviteCode}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType="go"
                    onSubmitEditing={() => void authenticate()}
                    onFocus={() =>
                      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 250)
                    }
                  />
                ) : null}
                {mode === 'register' ? (
                  <Text style={[styles.hint, { color: palette.muted }]}>
                    3–32 characters for the username, at least 8 for the password.
                  </Text>
                ) : null}
                <Button
                  label={mode === 'login' ? 'Sign in' : 'Create account'}
                  onPress={() => void authenticate()}
                  loading={busy}
                  disabled={
                    !username.trim() ||
                    password.length < (mode === 'register' ? 8 : 1) ||
                    (mode === 'register' &&
                      server.info.registrationRequiresCode === true &&
                      !inviteCode.trim())
                  }
                />
              </Animated.View>
            ) : (
              <Button
                label="Connect"
                icon="arrow-right"
                onPress={() => void checkServer()}
                loading={busy}
                disabled={!serverInput.trim()}
              />
            )}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, justifyContent: 'center', padding: 24, gap: 36 },
  hero: { gap: 10 },
  brand: { fontFamily: fonts.display, fontSize: 56, letterSpacing: -1.5 },
  tagline: { fontFamily: fonts.ui, fontSize: 16, lineHeight: 23, maxWidth: 320 },
  form: { gap: 16 },
  connected: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  connectedText: { fontFamily: fonts.uiMedium, fontSize: 13 },
  hint: { fontFamily: fonts.ui, fontSize: 12, marginTop: -6 },
  closed: { marginTop: 0, lineHeight: 17 },
});
