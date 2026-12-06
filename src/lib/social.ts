import { ApiError, NetworkError } from './api/client';
import type { Book, FriendsOverview, Loan, LoansOverview } from './api/types';

export function loanRequests(incoming: readonly Loan[]): Loan[] {
  return incoming.filter((l) => l.status === 'PENDING');
}

export function lentOut(incoming: readonly Loan[]): Loan[] {
  return incoming.filter((l) => l.status === 'ACTIVE');
}

export function pendingBadgeCount(
  friends: FriendsOverview | null,
  loans: LoansOverview | null,
): number {
  return (friends?.incoming.length ?? 0) + (loans ? loanRequests(loans.incoming).length : 0);
}

export function libraryLoanFrom(ownerId: string, outgoing: readonly Loan[]): Loan | null {
  return outgoing.find((l) => l.book === null && l.owner.id === ownerId) ?? null;
}

export function loanForBook(book: Book, outgoing: readonly Loan[]): Loan | null {
  const owner = book.owner;
  if (!owner) return null;
  const single = outgoing.find((l) => l.book?.id === book.id && l.status === 'ACTIVE');
  if (single) return single;
  const library = libraryLoanFrom(owner.id, outgoing);
  return library?.status === 'ACTIVE' ? library : null;
}

export function pendingRequestFor(
  bookId: string,
  ownerId: string,
  outgoing: readonly Loan[],
): Loan | null {
  const pending = outgoing.filter((l) => l.status === 'PENDING');
  return (
    pending.find((l) => l.book?.id === bookId) ??
    pending.find((l) => l.book === null && l.owner.id === ownerId) ??
    null
  );
}

export function loanLabel(loan: Loan): string {
  return loan.book?.title ?? 'Whole library';
}

export function borrowedFrom(book: Book): string | null {
  return book.owner?.username ?? null;
}

export function errorMessage(e: unknown): string {
  if (e instanceof NetworkError) return 'Server not reachable';
  return e instanceof Error ? e.message : 'Something went wrong';
}

const ADD_FRIEND_ERRORS: Record<number, string> = {
  404: 'No user with that name',
  409: 'Already friends or already requested',
  400: "You can't add yourself",
};

export function addFriendError(e: unknown): string {
  return (e instanceof ApiError && ADD_FRIEND_ERRORS[e.status]) || errorMessage(e);
}

export function returnPrompt(
  loan: Loan,
  library: readonly Book[],
): { title: string; message: string } {
  if (loan.book) {
    return {
      title: 'Return book?',
      message: `“${loan.book.title}” leaves your library. Your progress is kept if you borrow it again.`,
    };
  }
  const owner = loan.owner.username;
  const count = library.filter((b) => b.owner?.id === loan.owner.id).length;
  return {
    title: 'Return whole library?',
    message:
      count === 1
        ? `The one book from ${owner} leaves your library.`
        : `All ${count} books from ${owner} leave your library.`,
  };
}
