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
  rating?: number | null;
  private?: boolean;
  pageCount: number | null;
  createdAt: string;
  updatedAt: string;
  progress: Progress | null;
  owner?: User | null;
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
  rating?: number;
  private?: boolean;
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

export type Activity = { from: string; to: string; days: StatsDay[] };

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

export type Friend = { id: string; username: string; since: string };

export type FriendRequest = { id: string; user: User; createdAt: string };

export type FriendsOverview = {
  friends: Friend[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
};

export type AddFriendResult =
  { status: 'requested'; request: FriendRequest } | { status: 'friends'; friend: Friend };

export type BookAccess = 'NONE' | 'REQUESTED' | 'BORROWED';

export type FriendBook = {
  id: string;
  title: string;
  author: string | null;
  format: BookFormat;
  hasCover: boolean;
  pageCount: number | null;
  access: BookAccess;
};

export type LoanBook = Pick<FriendBook, 'id' | 'title' | 'author' | 'format' | 'hasCover'>;

export type LoanStatus = 'PENDING' | 'ACTIVE';

export type Loan = {
  id: string;
  owner: User;
  borrower: User;
  book: LoanBook | null;
  status: LoanStatus;
  createdAt: string;
  acceptedAt: string | null;
};

export type LoansOverview = { incoming: Loan[]; outgoing: Loan[] };

export type Quote = {
  id: string;
  bookId: string | null;
  bookTitle: string;
  bookAuthor: string | null;
  text: string;
  note: string | null;
  anchor: string;
  page: number | null;
  percentage: number | null;
  readable: boolean;
  createdAt: string;
  updatedAt: string;
};

export type NewQuote = {
  bookId: string;
  text: string;
  anchor: string;
  page?: number;
  percentage?: number;
  note?: string;
};
