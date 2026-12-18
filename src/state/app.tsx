import NetInfo from '@react-native-community/netinfo';
import * as DocumentPicker from 'expo-document-picker';
import { File, UploadType } from 'expo-file-system';
import * as Haptics from 'expo-haptics';
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AppState } from 'react-native';

import { ApiError, createApiClient, NetworkError, type ApiClient } from '../lib/api/client';
import type {
  AuthResponse,
  Book,
  BookPatch,
  BookStatus,
  FriendsOverview,
  Loan,
  LoansOverview,
  Progress,
} from '../lib/api/types';
import {
  downloadedIds,
  removeAllDownloads,
  removeDownload,
  removeDownloadsById,
} from '../lib/downloads';
import { applyPatch, orphanedDownloads, sortBooks, withProgress } from '../lib/library';
import { readJson, writeJson } from '../lib/storage/kv';
import { clearSession, loadSession, saveSession, type Session } from '../lib/storage/session';
import type { ProgressQueue } from '../lib/sync/progressQueue';
import { createProgressSync, type ProgressSync } from '../lib/sync/progressSync';
import { useToast } from './toast';

type Status = 'loading' | 'signedOut' | 'signedIn';
type ConflictListener = (progress: Progress) => void;

type AppContextValue = {
  status: Status;
  session: Session | null;
  api: ApiClient | null;
  books: Book[];
  downloaded: Set<string>;
  online: boolean;
  refreshing: boolean;
  uploading: number | null;
  signIn: (serverUrl: string, auth: AuthResponse) => Promise<void>;
  signOut: () => Promise<void>;
  refresh: () => Promise<void>;
  upload: () => Promise<boolean>;
  rename: (book: Book, title: string, author: string | null) => Promise<void>;
  changeStatus: (book: Book, status: BookStatus) => Promise<Book | null>;
  patchBook: (book: Book, patch: BookPatch) => Promise<Book | null>;
  remove: (book: Book) => Promise<void>;
  removeLocal: (book: Book) => void;
  markDownloaded: (book: Book) => void;
  reportProgress: (bookId: string, progress: Progress) => void;
  onConflict: (bookId: string, listener: ConflictListener) => () => void;
  friends: FriendsOverview | null;
  loans: LoansOverview | null;
  refreshSocial: () => Promise<LoansOverview | null>;
  endLoan: (loan: Loan) => Promise<boolean>;
};

const AppContext = createContext<AppContextValue | null>(null);

export function useApp(): AppContextValue {
  const value = useContext(AppContext);
  if (!value) throw new Error('useApp must be used inside AppProvider');
  return value;
}

const scopeKey = (session: Session, kind: string) =>
  `dread.${kind}.${session.serverUrl}.${session.user.id}`;

function messageOf(e: unknown): string {
  if (e instanceof NetworkError) return 'Server not reachable';
  if (e instanceof Error) return e.message;
  return 'Something went wrong';
}

export function AppProvider({ children }: { children: ReactNode }) {
  const toast = useToast();
  const [status, setStatus] = useState<Status>('loading');
  const [session, setSession] = useState<Session | null>(null);
  const [books, setBooks] = useState<Book[]>([]);
  const [downloaded, setDownloaded] = useState<Set<string>>(new Set());
  const [online, setOnline] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState<number | null>(null);
  const [friends, setFriends] = useState<FriendsOverview | null>(null);
  const [loans, setLoans] = useState<LoansOverview | null>(null);
  const listeners = useRef(new Map<string, Set<ConflictListener>>());
  const syncRef = useRef<ProgressSync | null>(null);

  const api = useMemo(
    () =>
      session
        ? createApiClient({ baseUrl: session.serverUrl, getToken: () => session.token })
        : null,
    [session],
  );

  const updateBooks = useCallback(
    (fn: (current: Book[]) => Book[]) => {
      setBooks((current) => {
        const next = sortBooks(fn(current));
        if (session) void writeJson(scopeKey(session, 'library'), next);
        return next;
      });
    },
    [session],
  );

  const signOut = useCallback(async () => {
    const current = api;
    syncRef.current?.dispose();
    syncRef.current = null;
    await clearSession();
    removeAllDownloads();
    setSession(null);
    setBooks([]);
    setDownloaded(new Set());
    setFriends(null);
    setLoans(null);
    setStatus('signedOut');
    await current?.logout().catch(() => {});
  }, [api]);

  const handleAuthError = useCallback(
    (e: unknown) => {
      if (e instanceof ApiError && e.status === 401) {
        toast('Session expired – please sign in again', 'error');
        void signOut();
        return true;
      }
      return false;
    },
    [signOut, toast],
  );

  const refreshSocial = useCallback(async () => {
    if (!api) return null;
    try {
      const [nextFriends, nextLoans] = await Promise.all([api.listFriends(), api.listLoans()]);
      setFriends(nextFriends);
      setLoans(nextLoans);
      return nextLoans;
    } catch (e) {
      handleAuthError(e);
      return null;
    }
  }, [api, handleAuthError]);

  const refresh = useCallback(async () => {
    if (!api) return;
    setRefreshing(true);
    void refreshSocial();
    try {
      await syncRef.current?.flush().catch(() => {});
      const fresh = await api.listBooks();
      const queued = session ? await readJson<ProgressQueue>(scopeKey(session, 'queue'), {}) : {};
      updateBooks(() =>
        Object.entries(queued).reduce(
          (acc, [bookId, progress]) => withProgress(acc, bookId, progress),
          fresh,
        ),
      );
      removeDownloadsById(orphanedDownloads(downloadedIds(), fresh));
      setDownloaded(downloadedIds());
      setOnline(true);
    } catch (e) {
      if (!handleAuthError(e)) {
        if (e instanceof NetworkError) setOnline(false);
        else toast(messageOf(e), 'error');
      }
    } finally {
      setRefreshing(false);
    }
  }, [api, handleAuthError, refreshSocial, session, toast, updateBooks]);

  const endLoan = useCallback(
    async (loan: Loan) => {
      if (!api) return false;
      try {
        await api.deleteLoan(loan.id);
        await refresh();
        return true;
      } catch (e) {
        if (!handleAuthError(e)) toast(messageOf(e), 'error');
        return false;
      }
    },
    [api, handleAuthError, refresh, toast],
  );

  useEffect(() => {
    void loadSession().then((s) => {
      setSession(s);
      setStatus(s ? 'signedIn' : 'signedOut');
    });
  }, []);

  useEffect(() => {
    if (!session || !api) return;
    let cancelled = false;
    void readJson<Book[]>(scopeKey(session, 'library'), []).then((cached) => {
      if (cancelled) return;
      setBooks((current) => (current.length ? current : cached));
      setDownloaded(downloadedIds());
    });

    const sync = createProgressSync({
      put: (bookId, progress) => api.putProgress(bookId, progress),
      store: {
        load: () => readJson<ProgressQueue>(scopeKey(session, 'queue'), {}),
        save: (queue) => writeJson(scopeKey(session, 'queue'), queue),
      },
      onConflict: (bookId, progress) => {
        updateBooks((current) => current.map((b) => (b.id === bookId ? { ...b, progress } : b)));
        listeners.current.get(bookId)?.forEach((l) => l(progress));
      },
    });
    syncRef.current = sync;
    const initialRefresh = setTimeout(() => void refresh(), 0);

    const appState = AppState.addEventListener('change', (state) => {
      if (state === 'active') void refresh();
      else void sync.flush().catch(() => {});
    });
    const net = NetInfo.addEventListener((state) => {
      const reachable = state.isConnected !== false && state.isInternetReachable !== false;
      setOnline(reachable);
      if (reachable) void sync.flush().catch(() => {});
    });

    return () => {
      cancelled = true;
      clearTimeout(initialRefresh);
      appState.remove();
      net();
      sync.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session, api]);

  const signIn = useCallback(async (serverUrl: string, auth: AuthResponse) => {
    const next: Session = { serverUrl, token: auth.token, user: auth.user };
    await saveSession(next);
    setSession(next);
    setStatus('signedIn');
  }, []);

  const upload = useCallback(async () => {
    if (!api) return false;
    const picked = await DocumentPicker.getDocumentAsync({
      type: ['application/pdf', 'application/epub+zip'],
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (picked.canceled || !picked.assets[0]) return false;
    const asset = picked.assets[0];
    const isEpub = asset.name.toLowerCase().endsWith('.epub');
    setUploading(0);
    try {
      const result = await new File(asset.uri).upload(api.uploadUrl(), {
        httpMethod: 'POST',
        uploadType: UploadType.MULTIPART,
        fieldName: 'file',
        mimeType: asset.mimeType ?? (isEpub ? 'application/epub+zip' : 'application/pdf'),
        headers: api.authHeaders(),
        parameters: { title: asset.name.replace(/\.(pdf|epub)$/i, '') },
        onProgress: ({ bytesSent, totalBytes }) =>
          totalBytes > 0 && setUploading(bytesSent / totalBytes),
      });
      if (result.status === 415) throw new Error('Only PDF and EPUB files are supported');
      if (result.status === 401) throw new ApiError(401, 'unauthorized');
      if (result.status >= 400) throw new Error(`Upload failed (${result.status})`);
      const book = JSON.parse(result.body) as Book;
      updateBooks((current) => [book, ...current.filter((b) => b.id !== book.id)]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      toast(
        result.status === 200
          ? `“${book.title}” is already in your library`
          : `Added “${book.title}”`,
        'success',
      );
      return true;
    } catch (e) {
      if (!handleAuthError(e)) toast(messageOf(e), 'error');
      return false;
    } finally {
      setUploading(null);
    }
  }, [api, handleAuthError, toast, updateBooks]);

  const rename = useCallback(
    async (book: Book, title: string, author: string | null) => {
      if (!api) return;
      try {
        const updated = await api.updateBook(book.id, { title, author });
        updateBooks((current) =>
          current.map((b) => (b.id === book.id ? { ...updated, progress: b.progress } : b)),
        );
      } catch (e) {
        if (!handleAuthError(e)) toast(messageOf(e), 'error');
      }
    },
    [api, handleAuthError, toast, updateBooks],
  );

  const patchBook = useCallback(
    async (book: Book, patch: BookPatch) => {
      if (!api) return null;
      const restore = (b: Book): Book => ({
        ...b,
        status: book.status,
        finishedAt: book.finishedAt,
        rating: book.rating,
        private: book.private,
      });
      updateBooks((current) => current.map((b) => (b.id === book.id ? applyPatch(b, patch) : b)));
      try {
        const updated = await api.updateBook(book.id, patch);
        updateBooks((current) =>
          current.map((b) => (b.id === book.id ? { ...updated, progress: b.progress } : b)),
        );
        return updated;
      } catch (e) {
        updateBooks((current) => current.map((b) => (b.id === book.id ? restore(b) : b)));
        if (!handleAuthError(e)) toast(messageOf(e), 'error');
        return null;
      }
    },
    [api, handleAuthError, toast, updateBooks],
  );

  const changeStatus = useCallback(
    (book: Book, status: BookStatus) => patchBook(book, { status }),
    [patchBook],
  );

  const remove = useCallback(
    async (book: Book) => {
      if (!api) return;
      try {
        await api.deleteBook(book.id);
        removeDownload(book);
        updateBooks((current) => current.filter((b) => b.id !== book.id));
        setDownloaded(downloadedIds());
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
      } catch (e) {
        if (!handleAuthError(e)) toast(messageOf(e), 'error');
      }
    },
    [api, handleAuthError, toast, updateBooks],
  );

  const removeLocal = useCallback((book: Book) => {
    removeDownload(book);
    setDownloaded(downloadedIds());
  }, []);

  const markDownloaded = useCallback((book: Book) => {
    setDownloaded((current) => new Set(current).add(book.id));
  }, []);

  const reportProgress = useCallback(
    (bookId: string, progress: Progress) => {
      updateBooks((current) =>
        withProgress(current, bookId, progress).map((b) =>
          b.id !== bookId
            ? b
            : {
                ...b,
                status: b.status === 'PLANNED' || !b.status ? 'READING' : b.status,
                pageCount: progress.totalPages ?? b.pageCount ?? null,
              },
        ),
      );
      syncRef.current?.report(bookId, progress);
    },
    [updateBooks],
  );

  const onConflict = useCallback((bookId: string, listener: ConflictListener) => {
    const set = listeners.current.get(bookId) ?? new Set();
    set.add(listener);
    listeners.current.set(bookId, set);
    return () => {
      set.delete(listener);
    };
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      status,
      session,
      api,
      books,
      downloaded,
      online,
      refreshing,
      uploading,
      signIn,
      signOut,
      refresh,
      upload,
      rename,
      changeStatus,
      patchBook,
      remove,
      removeLocal,
      markDownloaded,
      reportProgress,
      onConflict,
      friends,
      loans,
      refreshSocial,
      endLoan,
    }),
    [
      status,
      session,
      api,
      books,
      downloaded,
      online,
      refreshing,
      uploading,
      signIn,
      signOut,
      refresh,
      upload,
      rename,
      changeStatus,
      patchBook,
      remove,
      removeLocal,
      markDownloaded,
      reportProgress,
      onConflict,
      friends,
      loans,
      refreshSocial,
      endLoan,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}
