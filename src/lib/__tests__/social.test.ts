import { ApiError, NetworkError } from '../api/client';
import type { Book, FriendsOverview, Loan, LoansOverview, User } from '../api/types';
import {
  addFriendError,
  borrowedFrom,
  lentOut,
  libraryLoanFrom,
  loanForBook,
  loanLabel,
  loanRequests,
  pendingBadgeCount,
  pendingRequestFor,
  errorMessage,
  returnPrompt,
} from '../social';

const me: User = { id: 'me', username: 'phil' };
const bob: User = { id: 'bob', username: 'bob' };
const ann: User = { id: 'ann', username: 'ann' };

function loan(id: string, overrides: Partial<Loan> = {}): Loan {
  return {
    id,
    owner: bob,
    borrower: me,
    book: null,
    status: 'ACTIVE',
    createdAt: '2026-12-01T00:00:00.000Z',
    acceptedAt: '2026-12-01T00:00:00.000Z',
    ...overrides,
  };
}

const loanBook = (id: string) => ({
  id,
  title: `Title ${id}`,
  author: null,
  format: 'PDF' as const,
  hasCover: false,
});

function book(id: string, owner: User | null = null): Book {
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
    owner,
  };
}

const request = (id: string, user: User) => ({ id, user, createdAt: '2026-12-01T00:00:00.000Z' });

describe('pendingBadgeCount', () => {
  it('counts incoming friend requests and pending incoming loan requests', () => {
    const friends: FriendsOverview = {
      friends: [],
      incoming: [request('r1', bob), request('r2', ann)],
      outgoing: [request('r3', bob)],
    };
    const loans: LoansOverview = {
      incoming: [
        loan('l1', { owner: me, borrower: bob, status: 'PENDING' }),
        loan('l2', { owner: me, borrower: ann, status: 'ACTIVE' }),
      ],
      outgoing: [loan('l3', { status: 'PENDING' })],
    };
    expect(pendingBadgeCount(friends, loans)).toBe(3);
  });

  it('is zero without data', () => {
    expect(pendingBadgeCount(null, null)).toBe(0);
  });
});

describe('incoming loan lists', () => {
  const incoming = [
    loan('pending', { owner: me, borrower: bob, status: 'PENDING' }),
    loan('active', { owner: me, borrower: ann, status: 'ACTIVE' }),
  ];

  it('splits requests from active loans', () => {
    expect(loanRequests(incoming).map((l) => l.id)).toEqual(['pending']);
    expect(lentOut(incoming).map((l) => l.id)).toEqual(['active']);
  });
});

describe('loanForBook', () => {
  const outgoing = [
    loan('lib-bob', { book: null }),
    loan('single', { book: loanBook('b1') }),
    loan('lib-ann', { owner: ann, book: null, status: 'PENDING' }),
  ];

  it('prefers the single-book loan', () => {
    expect(loanForBook(book('b1', bob), outgoing)?.id).toBe('single');
  });

  it("falls back to the owner's active library loan", () => {
    expect(loanForBook(book('b2', bob), outgoing)?.id).toBe('lib-bob');
  });

  it('skips a pending single-book request when the library loan grants access', () => {
    const loans = [loan('req', { book: loanBook('b5'), status: 'PENDING' }), loan('lib')];
    expect(loanForBook(book('b5', bob), loans)?.id).toBe('lib');
  });

  it('ignores pending library loans and own books', () => {
    expect(loanForBook(book('b3', ann), outgoing)).toBeNull();
    expect(loanForBook(book('b1'), outgoing)).toBeNull();
  });
});

describe('libraryLoanFrom', () => {
  it('finds the whole-library loan of an owner in any state', () => {
    const outgoing = [
      loan('single', { book: loanBook('b1') }),
      loan('lib', { book: null, status: 'PENDING' }),
    ];
    expect(libraryLoanFrom('bob', outgoing)?.id).toBe('lib');
    expect(libraryLoanFrom('ann', outgoing)).toBeNull();
  });
});

describe('loanLabel', () => {
  it('names the book or the whole library', () => {
    expect(loanLabel(loan('a', { book: loanBook('b1') }))).toBe('Title b1');
    expect(loanLabel(loan('b'))).toBe('Whole library');
  });
});

describe('borrowedFrom', () => {
  it('returns the lender name for borrowed books only', () => {
    expect(borrowedFrom(book('b1', bob))).toBe('bob');
    expect(borrowedFrom(book('b2'))).toBeNull();
    expect(borrowedFrom({ ...book('b3'), owner: undefined })).toBeNull();
  });
});

describe('addFriendError', () => {
  it('maps API failures to readable messages', () => {
    expect(addFriendError(new ApiError(404, 'x'))).toBe('No user with that name');
    expect(addFriendError(new ApiError(409, 'x'))).toBe('Already friends or already requested');
    expect(addFriendError(new ApiError(400, 'x'))).toBe("You can't add yourself");
    expect(addFriendError(new NetworkError('x'))).toBe('Server not reachable');
    expect(addFriendError(new ApiError(500, 'boom'))).toBe('boom');
  });
});

describe('pendingRequestFor', () => {
  it('finds the pending single-book request first, then a pending library request', () => {
    const single = loan('single', { book: loanBook('b1'), status: 'PENDING' });
    const library = loan('lib', { status: 'PENDING' });
    expect(pendingRequestFor('b1', 'bob', [library, single])?.id).toBe('single');
    expect(pendingRequestFor('b2', 'bob', [library, single])?.id).toBe('lib');
  });

  it('ignores active loans and other owners', () => {
    const active = loan('active', { book: loanBook('b1') });
    const other = loan('ann', { owner: ann, status: 'PENDING' });
    expect(pendingRequestFor('b1', 'bob', [active, other])).toBeNull();
  });
});

describe('errorMessage', () => {
  it('describes network and API failures', () => {
    expect(errorMessage(new NetworkError('x'))).toBe('Server not reachable');
    expect(errorMessage(new ApiError(404, 'Loan not found'))).toBe('Loan not found');
    expect(errorMessage('weird')).toBe('Something went wrong');
  });
});

describe('returnPrompt', () => {
  it('explains returning a single book', () => {
    expect(returnPrompt(loan('a', { book: loanBook('b1') }), [])).toEqual({
      title: 'Return book?',
      message: '“Title b1” leaves your library. Your progress is kept if you borrow it again.',
    });
  });

  it("counts the owner's books when returning a whole library", () => {
    const books = [book('x', bob), book('y', bob), book('z', ann), book('own')];
    expect(returnPrompt(loan('lib'), books)).toEqual({
      title: 'Return whole library?',
      message: 'All 2 books from bob leave your library.',
    });
    expect(returnPrompt(loan('lib'), [book('x', bob)]).message).toBe(
      'The one book from bob leaves your library.',
    );
  });
});
