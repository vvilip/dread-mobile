import * as SecureStore from 'expo-secure-store';

import type { User } from '../api/types';
import { readJson, remove, writeJson } from './kv';

export type Session = {
  serverUrl: string;
  token: string;
  user: User;
};

const TOKEN_KEY = 'dread.token';
const META_KEY = 'dread.session';

type SessionMeta = Omit<Session, 'token'>;

export async function loadSession(): Promise<Session | null> {
  const [token, meta] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY),
    readJson<SessionMeta | null>(META_KEY, null),
  ]);
  return token && meta ? { ...meta, token } : null;
}

export async function saveSession({ token, ...meta }: Session): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await writeJson(META_KEY, meta);
}

export async function clearSession(): Promise<void> {
  await SecureStore.deleteItemAsync(TOKEN_KEY);
  await remove(META_KEY);
}

export async function lastServerUrl(): Promise<string | null> {
  return (await readJson<SessionMeta | null>(META_KEY, null))?.serverUrl ?? null;
}
