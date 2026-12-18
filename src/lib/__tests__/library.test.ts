import type { Book, Progress } from '../api/types';
import {
  applyPatch,
  continueReading,
  filterBooks,
  localFileName,
  nextRating,
  orphanedDownloads,
  sortBooks,
  sortLibrary,
  withProgress,
} from '../library';

function book(id: string, overrides: Partial<Book> = {}): Book {
  return {
    id,
    title: id,
    author: null,
    format: 'PDF',
    sizeBytes: 1,
    sha256: id,
    hasCover: false,
    status: 'PLANNED',
    finishedAt: null,
    pageCount: null,
    createdAt: '2026-11-01T00:00:00.000Z',
    updatedAt: '2026-11-01T00:00:00.000Z',
    progress: null,
    ...overrides,
  };
}

function progress(updatedAt: string, percentage = 0.3): Progress {
  return { locator: 'page:2', percentage, updatedAt, device: null };
}

describe('sortBooks', () => {
  it('orders by last read, then by creation date', () => {
    const books = [
      book('new-unread', { createdAt: '2026-11-20T00:00:00.000Z' }),
      book('old-unread', { createdAt: '2026-11-02T00:00:00.000Z' }),
      book('read-earlier', { progress: progress('2026-11-21T00:00:00.000Z') }),
      book('read-latest', { progress: progress('2026-11-24T00:00:00.000Z') }),
    ];
    expect(sortBooks(books).map((b) => b.id)).toEqual([
      'read-latest',
      'read-earlier',
      'new-unread',
      'old-unread',
    ]);
  });
});

describe('filterBooks', () => {
  const books = [
    book('a', { title: 'Der Steppenwolf', author: 'Hermann Hesse' }),
    book('b', { title: 'Dune', author: 'Frank Herbert' }),
  ];

  it('matches title and author case- and accent-insensitively', () => {
    expect(filterBooks(books, 'hesse').map((b) => b.id)).toEqual(['a']);
    expect(filterBooks(books, 'DÜNE').map((b) => b.id)).toEqual(['b']);
  });

  it('returns everything for a blank query', () => {
    expect(filterBooks(books, '  ')).toHaveLength(2);
  });
});

describe('continueReading', () => {
  it('picks the most recently read unfinished book', () => {
    const books = [
      book('finished', { progress: progress('2026-11-25T00:00:00.000Z', 1) }),
      book('reading', { progress: progress('2026-11-24T00:00:00.000Z', 0.4) }),
      book('older', { progress: progress('2026-11-20T00:00:00.000Z', 0.4) }),
    ];
    expect(continueReading(books)?.id).toBe('reading');
  });

  it('returns null when nothing is in progress', () => {
    expect(continueReading([book('x')])).toBeNull();
  });
});

describe('withProgress', () => {
  it('applies newer local progress to the matching book only', () => {
    const books = [book('a'), book('b')];
    const next = withProgress(books, 'b', progress('2026-11-25T00:00:00.000Z'));
    expect(next[0]?.progress).toBeNull();
    expect(next[1]?.progress?.updatedAt).toBe('2026-11-25T00:00:00.000Z');
  });

  it('ignores older progress', () => {
    const books = [book('a', { progress: progress('2026-11-25T00:00:00.000Z') })];
    const next = withProgress(books, 'a', progress('2026-11-01T00:00:00.000Z'));
    expect(next[0]?.progress?.updatedAt).toBe('2026-11-25T00:00:00.000Z');
  });
});

describe('localFileName', () => {
  it('derives the file extension from the format', () => {
    expect(localFileName(book('x'))).toBe('x.pdf');
    expect(localFileName(book('y', { format: 'EPUB' }))).toBe('y.epub');
  });
});

describe('orphanedDownloads', () => {
  it('lists downloaded ids that are no longer in the library', () => {
    expect(orphanedDownloads(new Set(['a', 'gone', 'b']), [book('a'), book('b')])).toEqual([
      'gone',
    ]);
  });

  it('keeps everything when the library still has the books', () => {
    expect(orphanedDownloads(new Set(['a']), [book('a')])).toEqual([]);
  });
});

describe('sortLibrary', () => {
  const zen = book('zen', {
    title: 'Zen',
    createdAt: '2026-01-03T00:00:00.000Z',
    rating: 3,
    finishedAt: '2026-03-01T00:00:00.000Z',
    progress: progress('2026-02-01T00:00:00.000Z'),
  });
  const alpha = book('alpha', {
    title: 'alpha',
    createdAt: '2026-01-01T00:00:00.000Z',
    rating: 5,
    progress: progress('2026-04-01T00:00:00.000Z'),
  });
  const middle = book('middle', {
    title: 'Middle',
    createdAt: '2026-01-02T00:00:00.000Z',
    finishedAt: '2026-05-01T00:00:00.000Z',
  });
  const all = [middle, zen, alpha];
  const ids = (books: Book[]) => books.map((b) => b.id);

  it('orders by last read by default', () => {
    expect(ids(sortLibrary(all, 'recent'))).toEqual(['alpha', 'zen', 'middle']);
  });

  it('puts the latest finished first and unfinished books last', () => {
    expect(ids(sortLibrary(all, 'finished'))).toEqual(['middle', 'zen', 'alpha']);
  });

  it('puts the best rated first and unrated books last', () => {
    expect(ids(sortLibrary(all, 'rating'))).toEqual(['alpha', 'zen', 'middle']);
  });

  it('sorts titles alphabetically regardless of case', () => {
    expect(ids(sortLibrary(all, 'title'))).toEqual(['alpha', 'middle', 'zen']);
  });

  it('puts the newest additions first', () => {
    expect(ids(sortLibrary(all, 'added'))).toEqual(['zen', 'middle', 'alpha']);
  });
});

describe('nextRating', () => {
  it('sets the tapped number of stars', () => {
    expect(nextRating(null, 4)).toBe(4);
    expect(nextRating(2, 5)).toBe(5);
  });

  it('clears the rating when the current star is tapped again', () => {
    expect(nextRating(4, 4)).toBe(0);
  });
});

describe('applyPatch', () => {
  it('stores a rating and clears it with zero', () => {
    expect(applyPatch(book('a'), { rating: 4 }).rating).toBe(4);
    expect(applyPatch(book('a', { rating: 4 }), { rating: 0 }).rating).toBeNull();
  });

  it('marks a book private', () => {
    expect(applyPatch(book('a'), { private: true }).private).toBe(true);
  });

  it('stamps the finish time when a book is done and clears it when reopened', () => {
    const done = applyPatch(book('a'), { status: 'DONE' }, '2026-12-18T10:00:00.000Z');
    expect(done.finishedAt).toBe('2026-12-18T10:00:00.000Z');
    expect(applyPatch(done, { status: 'READING' }).finishedAt).toBeNull();
  });

  it('keeps the rest of the book', () => {
    const original = book('a', { title: 'Dune', rating: 2 });
    expect(applyPatch(original, { private: true })).toMatchObject({ title: 'Dune', rating: 2 });
  });
});
