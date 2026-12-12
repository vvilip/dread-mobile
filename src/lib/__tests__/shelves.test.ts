import type { Book } from '../api/types';
import { defaultShelf, filterByShelf, shelfCounts } from '../library';

const make = (id: string, status: Book['status']): Book => ({
  id,
  title: id,
  author: null,
  format: 'PDF',
  sizeBytes: 1,
  sha256: id,
  hasCover: false,
  status,
  finishedAt: status === 'DONE' ? '2026-11-20T00:00:00.000Z' : null,
  pageCount: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  progress: null,
});

const books = [make('a', 'READING'), make('b', 'PLANNED'), make('c', 'DONE'), make('d', 'DONE')];

describe('shelves', () => {
  it('counts books per shelf', () => {
    expect(shelfCounts(books)).toEqual({ all: 4, READING: 1, PLANNED: 1, DONE: 2 });
  });

  it('filters by shelf', () => {
    expect(filterByShelf(books, 'all').map((b) => b.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(filterByShelf(books, 'DONE').map((b) => b.id)).toEqual(['c', 'd']);
    expect(filterByShelf(books, 'PLANNED').map((b) => b.id)).toEqual(['b']);
  });

  it('treats books without status as planned', () => {
    const legacy = { ...make('e', 'PLANNED'), status: undefined } as unknown as Book;
    expect(filterByShelf([legacy], 'PLANNED')).toHaveLength(1);
  });

  it('opens on the reading shelf, or on all books when nothing is being read', () => {
    expect(defaultShelf(books)).toBe('READING');
    expect(defaultShelf([make('b', 'PLANNED'), make('c', 'DONE')])).toBe('all');
    expect(defaultShelf([])).toBe('all');
  });
});
