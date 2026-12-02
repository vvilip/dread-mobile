import { ApiError, createApiClient, NetworkError } from '../api/client';
import type { Book, Progress } from '../api/types';

type Call = { url: string; init: RequestInit };

function fakeFetch(responses: Response[]) {
  const calls: Call[] = [];
  const fn = jest.fn(async (url: string, init: RequestInit = {}) => {
    calls.push({ url, init });
    const next = responses.shift();
    if (!next) throw new Error('no response queued');
    return next;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

function json(status: number, body: unknown) {
  return new Response(body === undefined ? null : JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

const progress: Progress = {
  locator: 'page:3',
  percentage: 0.1,
  updatedAt: '2026-11-25T10:00:00.000Z',
  device: 'iPhone',
};

const book: Book = {
  id: 'b1',
  title: 'Dune',
  author: 'Frank Herbert',
  format: 'PDF',
  sizeBytes: 10,
  sha256: 'abc',
  hasCover: false,
  status: 'PLANNED',
  finishedAt: null,
  pageCount: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  progress: null,
};

function client(responses: Response[], token: string | null = 'tok') {
  const f = fakeFetch(responses);
  const api = createApiClient({
    baseUrl: 'https://srv',
    getToken: () => token,
    fetch: f.fn,
  });
  return { api, calls: f.calls };
}

describe('api client', () => {
  it('reads server info without auth', async () => {
    const { api, calls } = client(
      [json(200, { name: 'dread', version: '1.0.0', registrationOpen: true })],
      null,
    );
    await expect(api.info()).resolves.toEqual({
      name: 'dread',
      version: '1.0.0',
      registrationOpen: true,
    });
    expect(calls[0]?.url).toBe('https://srv/api/info');
    expect(new Headers(calls[0]?.init.headers).has('Authorization')).toBe(false);
  });

  it('sends the invite code when registering with one', async () => {
    const auth = { token: 't', user: { id: 'u', username: 'friend' } };
    const { api, calls } = client([json(201, auth), json(201, auth)], null);
    await api.register('friend', 'longpassword', 'let-me-in');
    await api.register('friend', 'longpassword');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      username: 'friend',
      password: 'longpassword',
      registrationCode: 'let-me-in',
    });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({
      username: 'friend',
      password: 'longpassword',
    });
  });

  it('logs in with a JSON body', async () => {
    const auth = { token: 't', user: { id: 'u', username: 'phil' } };
    const { api, calls } = client([json(200, auth)], null);
    await expect(api.login('phil', 'secret123')).resolves.toEqual(auth);
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      username: 'phil',
      password: 'secret123',
    });
  });

  it('sends the bearer token on authenticated calls', async () => {
    const { api, calls } = client([json(200, [book])]);
    await expect(api.listBooks()).resolves.toEqual([book]);
    expect(new Headers(calls[0]?.init.headers).get('Authorization')).toBe('Bearer tok');
  });

  it('turns error bodies into ApiError', async () => {
    const { api } = client([json(401, { error: 'bad credentials' })], null);
    const err = await api.login('phil', 'nope').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 401, message: 'bad credentials' });
  });

  it('wraps transport failures into NetworkError', async () => {
    const api = createApiClient({
      baseUrl: 'https://srv',
      getToken: () => 'tok',
      fetch: (async () => {
        throw new TypeError('Network request failed');
      }) as unknown as typeof fetch,
    });
    await expect(api.listBooks()).rejects.toBeInstanceOf(NetworkError);
  });

  it('returns null progress on 404', async () => {
    const { api } = client([json(404, { error: 'none' })]);
    await expect(api.getProgress('b1')).resolves.toBeNull();
  });

  it('reports saved progress', async () => {
    const { api, calls } = client([json(200, progress)]);
    await expect(api.putProgress('b1', progress)).resolves.toEqual({ status: 'saved', progress });
    expect(calls[0]?.url).toBe('https://srv/api/books/b1/progress');
    expect(calls[0]?.init.method).toBe('PUT');
  });

  it('reports a conflict with the newer server progress on 409', async () => {
    const newer = { ...progress, locator: 'page:42', updatedAt: '2026-11-25T11:00:00.000Z' };
    const { api } = client([json(409, newer)]);
    await expect(api.putProgress('b1', progress)).resolves.toEqual({
      status: 'conflict',
      progress: newer,
    });
  });

  it('patches book metadata and deletes books', async () => {
    const { api, calls } = client([
      json(200, { ...book, title: 'Dune Messiah' }),
      json(204, undefined),
    ]);
    await expect(api.updateBook('b1', { title: 'Dune Messiah' })).resolves.toMatchObject({
      title: 'Dune Messiah',
    });
    await expect(api.deleteBook('b1')).resolves.toBeUndefined();
    expect(calls[0]?.init.method).toBe('PATCH');
    expect(calls[1]?.init.method).toBe('DELETE');
    expect(calls[1]?.url).toBe('https://srv/api/books/b1');
  });

  it('builds file and cover URLs', () => {
    const { api } = client([]);
    expect(api.fileUrl('b1')).toBe('https://srv/api/books/b1/file');
    expect(api.coverUrl('b1')).toBe('https://srv/api/books/b1/cover');
    expect(api.uploadUrl()).toBe('https://srv/api/books');
    expect(api.authHeaders()).toEqual({ Authorization: 'Bearer tok' });
  });
});

describe('stats and status', () => {
  it('fetches stats for a date range', async () => {
    const body = {
      from: '2026-11-20',
      to: '2026-11-26',
      pagesRead: 10,
      secondsRead: 600,
      booksFinished: 1,
      totals: { books: 2, planned: 1, reading: 0, done: 1, pagesRead: 10 },
      days: [{ date: '2026-11-25', pages: 10, seconds: 600 }],
      books: [],
    };
    const { api, calls } = client([json(200, body)]);
    await expect(api.stats({ from: '2026-11-20', to: '2026-11-26' })).resolves.toEqual(body);
    expect(calls[0]?.url).toBe('https://srv/api/stats?from=2026-11-20&to=2026-11-26');
  });

  it('fetches default stats without a range', async () => {
    const { api, calls } = client([json(200, {})]);
    await api.stats();
    expect(calls[0]?.url).toBe('https://srv/api/stats');
  });

  it('patches the book status', async () => {
    const { api, calls } = client([json(200, { ...book, status: 'DONE' })]);
    await expect(api.updateBook('b1', { status: 'DONE' })).resolves.toMatchObject({
      status: 'DONE',
    });
    expect(calls[0]?.init.method).toBe('PATCH');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ status: 'DONE' });
  });
});
