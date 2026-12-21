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

  it('loads shared EPUB locations, or null when none are shared', async () => {
    const locations = ['epubcfi(/6/2!/4/1:0)'];
    const { api, calls } = client([json(200, locations), json(404, { error: 'not found' })]);
    await expect(api.getLocations('b1')).resolves.toEqual(locations);
    await expect(api.getLocations('b1')).resolves.toBeNull();
    expect(calls[0]?.url).toBe('https://srv/api/books/b1/locations');
  });

  it('shares EPUB locations', async () => {
    const { api, calls } = client([new Response(null, { status: 204 })]);
    await api.putLocations('b1', ['epubcfi(/6/2!/4/1:0)']);
    expect(calls[0]?.init.method).toBe('PUT');
    expect(calls[0]?.init.body).toBe(JSON.stringify(['epubcfi(/6/2!/4/1:0)']));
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

describe('friends', () => {
  const bob = { id: 'u2', username: 'bob' };
  const request = { id: 'r1', user: bob, createdAt: '2026-12-01T00:00:00.000Z' };
  const friend = { id: 'u2', username: 'bob', since: '2026-12-01T00:00:00.000Z' };

  it('lists friends and requests', async () => {
    const body = { friends: [friend], incoming: [request], outgoing: [] };
    const { api, calls } = client([json(200, body)]);
    await expect(api.listFriends()).resolves.toEqual(body);
    expect(calls[0]?.url).toBe('https://srv/api/friends');
  });

  it('reports a sent request on 201', async () => {
    const { api, calls } = client([json(201, request)]);
    await expect(api.addFriend('Bob')).resolves.toEqual({ status: 'requested', request });
    expect(calls[0]?.init.method).toBe('POST');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ username: 'Bob' });
  });

  it('reports an immediate friendship on 200', async () => {
    const { api } = client([json(200, friend)]);
    await expect(api.addFriend('bob')).resolves.toEqual({ status: 'friends', friend });
  });

  it('throws ApiError for unknown usernames', async () => {
    const { api } = client([json(404, { error: 'unknown user' })]);
    await expect(api.addFriend('ghost')).rejects.toMatchObject({ status: 404 });
  });

  it('accepts, declines and unfriends', async () => {
    const { api, calls } = client([json(200, friend), json(204, undefined), json(204, undefined)]);
    await expect(api.acceptFriendRequest('r1')).resolves.toEqual(friend);
    await api.deleteFriendRequest('r1');
    await api.unfriend('u2');
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([
      ['POST', 'https://srv/api/friends/requests/r1/accept'],
      ['DELETE', 'https://srv/api/friends/requests/r1'],
      ['DELETE', 'https://srv/api/friends/u2'],
    ]);
  });

  it("lists a friend's books", async () => {
    const books = [
      {
        id: 'b9',
        title: 'Dune',
        author: null,
        format: 'EPUB',
        hasCover: true,
        pageCount: null,
        access: 'NONE',
      },
    ];
    const { api, calls } = client([json(200, books)]);
    await expect(api.friendBooks('u2')).resolves.toEqual(books);
    expect(calls[0]?.url).toBe('https://srv/api/friends/u2/books');
  });

  it("loads a friend's daily reading activity", async () => {
    const activity = {
      from: '2025-12-22',
      to: '2026-12-21',
      days: [{ date: '2026-12-20', pages: 23, seconds: 1800 }],
    };
    const { api, calls } = client([json(200, activity)]);
    await expect(api.friendActivity('u2')).resolves.toEqual(activity);
    expect(calls[0]?.url).toBe('https://srv/api/friends/u2/activity');
  });
});

describe('loans', () => {
  const loan = {
    id: 'l1',
    owner: { id: 'u2', username: 'bob' },
    borrower: { id: 'u1', username: 'phil' },
    book: null,
    status: 'PENDING',
    createdAt: '2026-12-01T00:00:00.000Z',
    acceptedAt: null,
  };

  it('lists loans', async () => {
    const body = { incoming: [], outgoing: [loan] };
    const { api, calls } = client([json(200, body)]);
    await expect(api.listLoans()).resolves.toEqual(body);
    expect(calls[0]?.url).toBe('https://srv/api/loans');
  });

  it('requests a single book or a whole library', async () => {
    const { api, calls } = client([json(201, loan), json(201, loan)]);
    await api.requestBookLoan('b9');
    await api.requestLibraryLoan('u2');
    expect(calls.map((c) => c.init.method)).toEqual(['POST', 'POST']);
    expect(calls[0]?.url).toBe('https://srv/api/loans');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ bookId: 'b9' });
    expect(JSON.parse(String(calls[1]?.init.body))).toEqual({ ownerId: 'u2' });
  });

  it('accepts and ends loans', async () => {
    const { api, calls } = client([json(200, { ...loan, status: 'ACTIVE' }), json(204, undefined)]);
    await expect(api.acceptLoan('l1')).resolves.toMatchObject({ status: 'ACTIVE' });
    await api.deleteLoan('l1');
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([
      ['POST', 'https://srv/api/loans/l1/accept'],
      ['DELETE', 'https://srv/api/loans/l1'],
    ]);
  });
});

describe('quotes', () => {
  const quote = {
    id: 'q1',
    bookId: 'b1',
    bookTitle: 'Dune',
    bookAuthor: 'Frank Herbert',
    text: 'Fear is the mind-killer.',
    note: null,
    anchor: 'epubcfi(/6/14!/4/2,/1:0,/1:24)',
    page: 12,
    percentage: 0.08,
    readable: true,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };

  it('lists all quotes or the quotes of one book', async () => {
    const { api, calls } = client([json(200, [quote]), json(200, [])]);
    await expect(api.listQuotes()).resolves.toEqual([quote]);
    await api.listQuotes('b 1');
    expect(calls[0]?.url).toBe('https://srv/api/quotes');
    expect(calls[1]?.url).toBe('https://srv/api/quotes?bookId=b+1');
  });

  it('creates a quote', async () => {
    const { api, calls } = client([json(201, quote)]);
    await expect(
      api.createQuote({
        bookId: 'b1',
        text: quote.text,
        anchor: quote.anchor,
        page: 12,
        percentage: 0.08,
      }),
    ).resolves.toEqual(quote);
    expect(calls[0]?.init.method).toBe('POST');
    expect(calls[0]?.url).toBe('https://srv/api/quotes');
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({
      bookId: 'b1',
      text: quote.text,
      anchor: quote.anchor,
      page: 12,
      percentage: 0.08,
    });
  });

  it('updates the note and deletes a quote', async () => {
    const { api, calls } = client([json(200, { ...quote, note: 'fridge' }), json(204, undefined)]);
    await expect(api.updateQuoteNote('q1', 'fridge')).resolves.toMatchObject({ note: 'fridge' });
    await api.deleteQuote('q1');
    expect(calls.map((c) => [c.init.method, c.url])).toEqual([
      ['PATCH', 'https://srv/api/quotes/q1'],
      ['DELETE', 'https://srv/api/quotes/q1'],
    ]);
    expect(JSON.parse(String(calls[0]?.init.body))).toEqual({ note: 'fridge' });
  });

  it('surfaces a missing book as an api error', async () => {
    const { api } = client([json(404, { error: 'Book not found' })]);
    await expect(
      api.createQuote({ bookId: 'gone', text: 'x', anchor: 'pdf:1:0-1' }),
    ).rejects.toEqual(new ApiError(404, 'Book not found'));
  });
});
