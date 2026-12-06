import type { Book, Progress } from '../api/types';
import {
  continueReading,
  filterBooks,
  localFileName,
  orphanedDownloads,
  sortBooks,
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
