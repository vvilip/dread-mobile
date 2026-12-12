import type { Book, BookStatus, Progress } from './api/types';

const time = (iso: string | undefined) => (iso ? Date.parse(iso) : 0);

export function sortBooks(books: readonly Book[]): Book[] {
  return [...books].sort(
    (a, b) =>
      time(b.progress?.updatedAt) - time(a.progress?.updatedAt) ||
      time(b.createdAt) - time(a.createdAt),
  );
}

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();

export function filterBooks(books: readonly Book[], query: string): Book[] {
  const q = fold(query.trim());
  if (!q) return [...books];
  return books.filter((b) => fold(`${b.title} ${b.author ?? ''}`).includes(q));
}

export function continueReading(books: readonly Book[]): Book | null {
  const reading = books.filter(
    (b) => b.progress && b.progress.percentage < 0.99 && b.status !== 'DONE',
  );
  return sortBooks(reading)[0] ?? null;
}

export function withProgress(books: readonly Book[], bookId: string, progress: Progress): Book[] {
  return books.map((b) =>
    b.id === bookId && time(progress.updatedAt) >= time(b.progress?.updatedAt)
      ? { ...b, progress }
      : b,
  );
}

export function localFileName(book: Pick<Book, 'id' | 'format'>): string {
  return `${book.id}.${book.format === 'EPUB' ? 'epub' : 'pdf'}`;
}

export type Shelf = 'all' | BookStatus;

export const statusOf = (book: Book): BookStatus => book.status ?? 'PLANNED';

export function defaultShelf(books: readonly Book[]): Shelf {
  return books.some((b) => statusOf(b) === 'READING') ? 'READING' : 'all';
}

export function filterByShelf(books: readonly Book[], shelf: Shelf): Book[] {
  return shelf === 'all' ? [...books] : books.filter((b) => statusOf(b) === shelf);
}

export function shelfCounts(books: readonly Book[]): Record<Shelf, number> {
  const counts: Record<Shelf, number> = { all: books.length, READING: 0, PLANNED: 0, DONE: 0 };
  books.forEach((b) => {
    counts[statusOf(b)] += 1;
  });
  return counts;
}

export function orphanedDownloads(
  downloaded: ReadonlySet<string>,
  books: readonly Book[],
): string[] {
  const known = new Set(books.map((b) => b.id));
  return [...downloaded].filter((id) => !known.has(id));
}
