import type {
  Activity,
  AddFriendResult,
  AuthResponse,
  Book,
  BookPatch,
  Friend,
  FriendBook,
  FriendRequest,
  FriendsOverview,
  Loan,
  LoansOverview,
  NewQuote,
  Progress,
  PutProgressResult,
  Quote,
  ServerInfo,
  Stats,
  StatsRange,
  User,
} from './types';

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class NetworkError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'NetworkError';
  }
}

export type ApiClientOptions = {
  baseUrl: string;
  getToken: () => string | null;
  fetch?: typeof fetch;
};

type RequestOptions = {
  method?: string;
  body?: unknown;
  auth?: boolean;
};

export type ApiClient = ReturnType<typeof createApiClient>;

export function createApiClient({ baseUrl, getToken, fetch: doFetch = fetch }: ApiClientOptions) {
  const url = (path: string) => `${baseUrl}/api${path}`;

  const authHeaders = (): Record<string, string> => {
    const token = getToken();
    return token ? { Authorization: `Bearer ${token}` } : {};
  };

  async function send(path: string, { method = 'GET', body, auth = true }: RequestOptions = {}) {
    const headers: Record<string, string> = { Accept: 'application/json' };
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    if (auth) Object.assign(headers, authHeaders());
    try {
      return await doFetch(url(path), {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch (e) {
      throw new NetworkError(e instanceof Error ? e.message : 'Network request failed');
    }
  }

  async function failure(response: Response): Promise<ApiError> {
    const text = await response.text().catch(() => '');
    let message = text || `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { error?: unknown };
      if (typeof parsed.error === 'string') message = parsed.error;
    } catch {}
    return new ApiError(response.status, message);
  }

  async function request<T>(path: string, options?: RequestOptions): Promise<T> {
    const response = await send(path, options);
    if (!response.ok) throw await failure(response);
    if (response.status === 204) return undefined as T;
    return (await response.json()) as T;
  }

  return {
    authHeaders,
    fileUrl: (id: string) => url(`/books/${id}/file`),
    coverUrl: (id: string) => url(`/books/${id}/cover`),
    uploadUrl: () => url('/books'),

    info: () => request<ServerInfo>('/info', { auth: false }),
    login: (username: string, password: string) =>
      request<AuthResponse>('/auth/login', {
        method: 'POST',
        body: { username, password },
        auth: false,
      }),
    register: (username: string, password: string, registrationCode?: string) =>
      request<AuthResponse>('/auth/register', {
        method: 'POST',
        body: registrationCode ? { username, password, registrationCode } : { username, password },
        auth: false,
      }),
    logout: () => request<void>('/auth/logout', { method: 'POST' }),
    me: () => request<User>('/auth/me'),

    listBooks: () => request<Book[]>('/books'),
    getBook: (id: string) => request<Book>(`/books/${id}`),
    updateBook: (id: string, patch: BookPatch) =>
      request<Book>(`/books/${id}`, { method: 'PATCH', body: patch }),
    deleteBook: (id: string) => request<void>(`/books/${id}`, { method: 'DELETE' }),

    listFriends: () => request<FriendsOverview>('/friends'),
    async addFriend(username: string): Promise<AddFriendResult> {
      const response = await send('/friends', { method: 'POST', body: { username } });
      if (!response.ok) throw await failure(response);
      return response.status === 201
        ? { status: 'requested', request: (await response.json()) as FriendRequest }
        : { status: 'friends', friend: (await response.json()) as Friend };
    },
    acceptFriendRequest: (id: string) =>
      request<Friend>(`/friends/requests/${id}/accept`, { method: 'POST' }),
    deleteFriendRequest: (id: string) =>
      request<void>(`/friends/requests/${id}`, { method: 'DELETE' }),
    unfriend: (userId: string) => request<void>(`/friends/${userId}`, { method: 'DELETE' }),
    friendBooks: (userId: string) => request<FriendBook[]>(`/friends/${userId}/books`),
    friendActivity: (userId: string) => request<Activity>(`/friends/${userId}/activity`),

    listLoans: () => request<LoansOverview>('/loans'),
    requestBookLoan: (bookId: string) =>
      request<Loan>('/loans', { method: 'POST', body: { bookId } }),
    requestLibraryLoan: (ownerId: string) =>
      request<Loan>('/loans', { method: 'POST', body: { ownerId } }),
    acceptLoan: (id: string) => request<Loan>(`/loans/${id}/accept`, { method: 'POST' }),
    deleteLoan: (id: string) => request<void>(`/loans/${id}`, { method: 'DELETE' }),

    listQuotes: (bookId?: string) =>
      request<Quote[]>(
        bookId ? `/quotes?${new URLSearchParams({ bookId }).toString()}` : '/quotes',
      ),
    createQuote: (quote: NewQuote) => request<Quote>('/quotes', { method: 'POST', body: quote }),
    updateQuoteNote: (id: string, note: string) =>
      request<Quote>(`/quotes/${id}`, { method: 'PATCH', body: { note } }),
    deleteQuote: (id: string) => request<void>(`/quotes/${id}`, { method: 'DELETE' }),

    stats: (range: StatsRange = {}) => {
      const query = new URLSearchParams();
      if (range.from) query.set('from', range.from);
      if (range.to) query.set('to', range.to);
      const qs = query.toString();
      return request<Stats>(`/stats${qs ? `?${qs}` : ''}`);
    },

    async getProgress(id: string): Promise<Progress | null> {
      const response = await send(`/books/${id}/progress`);
      if (response.status === 404) return null;
      if (!response.ok) throw await failure(response);
      return (await response.json()) as Progress;
    },

    async getLocations(id: string): Promise<string[] | null> {
      const response = await send(`/books/${id}/locations`);
      if (response.status === 404) return null;
      if (!response.ok) throw await failure(response);
      return (await response.json()) as string[];
    },

    async putLocations(id: string, locations: readonly string[]): Promise<void> {
      const response = await send(`/books/${id}/locations`, { method: 'PUT', body: locations });
      if (!response.ok) throw await failure(response);
    },

    async putProgress(id: string, progress: Progress): Promise<PutProgressResult> {
      const response = await send(`/books/${id}/progress`, { method: 'PUT', body: progress });
      if (response.status === 409) {
        return { status: 'conflict', progress: (await response.json()) as Progress };
      }
      if (!response.ok) throw await failure(response);
      return { status: 'saved', progress: (await response.json()) as Progress };
    },
  };
}
