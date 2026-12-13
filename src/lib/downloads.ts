import { Directory, File, Paths } from 'expo-file-system';

import type { ApiClient } from './api/client';
import type { Book } from './api/types';
import { parseEpubLocations } from './epubPosition';
import { localFileName } from './library';

function booksDir(): Directory {
  const dir = new Directory(Paths.document, 'books');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return dir;
}

export function localFile(book: Pick<Book, 'id' | 'format'>): File {
  return new File(booksDir(), localFileName(book));
}

function epubLocationsFile(book: Pick<Book, 'id'>): File {
  const dir = new Directory(Paths.document, 'epub-locations');
  if (!dir.exists) dir.create({ intermediates: true, idempotent: true });
  return new File(dir, `${book.id}.json`);
}

export async function savedEpubLocations(book: Pick<Book, 'id'>): Promise<string[] | null> {
  const file = epubLocationsFile(book);
  return file.exists ? parseEpubLocations(await file.text()) : null;
}

export async function saveEpubLocations(
  book: Pick<Book, 'id'>,
  locations: readonly string[],
): Promise<void> {
  if (locations.length > 0) await epubLocationsFile(book).write(JSON.stringify(locations));
}

export function isDownloaded(book: Pick<Book, 'id' | 'format'>): boolean {
  return localFile(book).exists;
}

export function downloadedIds(): Set<string> {
  return new Set(
    booksDir()
      .list()
      .filter((entry): entry is File => entry instanceof File)
      .map((f) => f.name.replace(/\.(pdf|epub)$/, '')),
  );
}

export async function downloadBook(
  book: Book,
  api: ApiClient,
  onProgress: (fraction: number) => void,
): Promise<File> {
  const target = localFile(book);
  if (target.exists) return target;
  const partial = new File(booksDir(), `${localFileName(book)}.part`);
  if (partial.exists) partial.delete();
  await File.downloadFileAsync(api.fileUrl(book.id), partial, {
    headers: api.authHeaders(),
    idempotent: true,
    onProgress: ({ bytesWritten, totalBytes }) => {
      const total = totalBytes > 0 ? totalBytes : book.sizeBytes;
      if (total > 0) onProgress(Math.min(1, bytesWritten / total));
    },
  });
  await partial.move(target);
  onProgress(1);
  return target;
}

export function removeDownload(book: Pick<Book, 'id' | 'format'>): void {
  const file = localFile(book);
  if (file.exists) file.delete();
  const locations = epubLocationsFile(book);
  if (locations.exists) locations.delete();
}

export function removeDownloadsById(ids: readonly string[]): void {
  ids.forEach((id) =>
    (['PDF', 'EPUB'] as const).forEach((format) => removeDownload({ id, format })),
  );
}

export function removeAllDownloads(): void {
  [new Directory(Paths.document, 'books'), new Directory(Paths.document, 'epub-locations')].forEach(
    (dir) => dir.exists && dir.delete(),
  );
}
