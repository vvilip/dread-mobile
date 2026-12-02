export type BookFormat = 'PDF' | 'EPUB';

export type Progress = {
  locator: string;
  percentage: number;
  updatedAt: string;
  device: string | null;
  page?: number | null;
  totalPages?: number | null;
  jumped?: boolean;
};

export type BookStatus = 'PLANNED' | 'READING' | 'DONE';

export type Book = {
  id: string;
  title: string;
  author: string | null;
  format: BookFormat;
  sizeBytes: number;
  sha256: string;
  hasCover: boolean;
  status: BookStatus;
  finishedAt: string | null;
  pageCount: number | null;
  createdAt: string;
  updatedAt: string;
  progress: Progress | null;
};

export type User = {
  id: string;
  username: string;
};

export type AuthResponse = {
  token: string;
  user: User;
};

export type ServerInfo = {
  name: string;
  version: string;
  registrationOpen: boolean;
  registrationRequiresCode?: boolean;
};

export type BookPatch = {
  title?: string;
  author?: string | null;
  status?: BookStatus;
};

export type StatsRange = { from?: string; to?: string };

export type StatsDay = { date: string; pages: number; seconds: number };

export type StatsBook = {
  bookId: string;
  title: string;
  author: string | null;
  status: BookStatus;
  finishedAt: string | null;
  pages: number;
  seconds: number;
  pagesPerHour: number | null;
};

export type Stats = {
  from: string;
  to: string;
  pagesRead: number;
  secondsRead: number;
  booksFinished: number;
  totals: { books: number; planned: number; reading: number; done: number; pagesRead: number };
  days: StatsDay[];
  books: StatsBook[];
};

export type PutProgressResult =
  { status: 'saved'; progress: Progress } | { status: 'conflict'; progress: Progress };
