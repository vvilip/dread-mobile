import type { Quote } from '../api/types';
import {
  cleanQuoteText,
  epubHighlights,
  filterQuotes,
  newQuote,
  pdfHighlights,
  quoteBookKey,
  quoteBooks,
  quoteMeta,
  shareText,
  withoutQuote,
  withQuote,
} from '../quotes';

function quote(id: string, overrides: Partial<Quote> = {}): Quote {
  return {
    id,
    bookId: 'dune',
    bookTitle: 'Dune',
    bookAuthor: 'Frank Herbert',
    text: 'Fear is the mind-killer.',
    note: null,
    anchor: 'epubcfi(/6/14!/4/2,/1:0,/1:24)',
    page: 12,
    percentage: 0.08,
    readable: true,
    createdAt: '2026-12-01T10:00:00.000Z',
    updatedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

const fear = quote('fear');
const spice = quote('spice', {
  text: 'The spice must flow.',
  note: 'Guild motto',
  createdAt: '2026-12-03T10:00:00.000Z',
});
const hobbit = quote('hobbit', {
  bookId: 'hobbit',
  bookTitle: 'The Hobbit',
  bookAuthor: 'J. R. R. Tolkien',
  text: 'In a hole in the ground there lived a hobbit.',
  anchor: 'pdf:1:0-45',
  page: 1,
  createdAt: '2026-12-02T10:00:00.000Z',
});
const orphan = quote('orphan', {
  bookId: null,
  bookTitle: 'Deleted Book',
  bookAuthor: null,
  readable: false,
  text: 'Gone but quoted.',
  createdAt: '2026-11-01T10:00:00.000Z',
});
const all = [fear, orphan, hobbit, spice];

describe('filterQuotes', () => {
  it('lists newest first', () => {
    expect(filterQuotes(all, { book: null, query: '' }).map((q) => q.id)).toEqual([
      'spice',
      'hobbit',
      'fear',
      'orphan',
    ]);
  });

  it('filters by book', () => {
    expect(filterQuotes(all, { book: 'dune', query: '' }).map((q) => q.id)).toEqual([
      'spice',
      'fear',
    ]);
    expect(filterQuotes(all, { book: quoteBookKey(orphan), query: '' }).map((q) => q.id)).toEqual([
      'orphan',
    ]);
  });

  it('searches text, note, title and author case-insensitively', () => {
    const ids = (query: string) => filterQuotes(all, { book: null, query }).map((q) => q.id);
    expect(ids('MIND')).toEqual(['fear']);
    expect(ids('guild')).toEqual(['spice']);
    expect(ids('tolkien')).toEqual(['hobbit']);
    expect(ids('deleted')).toEqual(['orphan']);
    expect(ids('  spice   flow ')).toEqual(['spice']);
    expect(ids('nothing like this')).toEqual([]);
  });

  it('combines book filter and search', () => {
    expect(filterQuotes(all, { book: 'hobbit', query: 'fear' })).toEqual([]);
  });
});

describe('quoteBooks', () => {
  it('lists the books that have quotes, by title, with counts', () => {
    expect(quoteBooks(all)).toEqual([
      { key: quoteBookKey(orphan), title: 'Deleted Book', author: null, count: 1 },
      { key: 'dune', title: 'Dune', author: 'Frank Herbert', count: 2 },
      { key: 'hobbit', title: 'The Hobbit', author: 'J. R. R. Tolkien', count: 1 },
    ]);
  });
});

describe('quoteMeta', () => {
  it('shows page and date', () => {
    expect(quoteMeta(fear)).toBe('Page 12 · 1 Dec 2026');
  });

  it('falls back to percentage or date only', () => {
    expect(quoteMeta(quote('x', { page: null, percentage: 0.254 }))).toBe('25% · 1 Dec 2026');
    expect(quoteMeta(quote('x', { page: null, percentage: null }))).toBe('1 Dec 2026');
  });
});

describe('highlights', () => {
  it('extracts pdf highlights', () => {
    expect(pdfHighlights(all)).toEqual([{ id: 'hobbit', page: 1, start: 0, end: 45 }]);
  });

  it('extracts epub highlights', () => {
    expect(epubHighlights([fear, hobbit])).toEqual([
      { id: 'fear', cfi: 'epubcfi(/6/14!/4/2,/1:0,/1:24)' },
    ]);
  });
});

describe('cleanQuoteText', () => {
  it('collapses whitespace and line breaks', () => {
    expect(cleanQuoteText('  Fear is\nthe   mind-\tkiller. \n')).toBe('Fear is the mind- killer.');
  });
});

describe('newQuote', () => {
  it('builds the request body from a selection', () => {
    expect(
      newQuote({
        bookId: 'dune',
        text: ' Fear is\nthe mind-killer. ',
        anchor: 'pdf:3:1-20',
        page: 3,
        percentage: 0.25,
      }),
    ).toEqual({
      bookId: 'dune',
      text: 'Fear is the mind-killer.',
      anchor: 'pdf:3:1-20',
      page: 3,
      percentage: 0.25,
    });
  });

  it('omits unknown position and caps the text length', () => {
    const body = newQuote({
      bookId: 'dune',
      text: 'a'.repeat(6000),
      anchor: 'pdf:3:1-20',
      page: null,
      percentage: null,
    });
    expect(body).toEqual({ bookId: 'dune', text: 'a'.repeat(5000), anchor: 'pdf:3:1-20' });
  });

  it('clamps the percentage into 0..1', () => {
    expect(
      newQuote({ bookId: 'd', text: 'x', anchor: 'pdf:1:0-1', page: 1, percentage: 1.2 })
        .percentage,
    ).toBe(1);
  });
});

describe('shareText', () => {
  it('quotes the text with its source', () => {
    expect(shareText(fear)).toBe('“Fear is the mind-killer.”\n— Dune, Frank Herbert');
    expect(shareText(orphan)).toBe('“Gone but quoted.”\n— Deleted Book');
  });
});

describe('list updates', () => {
  it('adds new quotes first and replaces edited ones in place', () => {
    expect(withQuote([fear], spice).map((q) => q.id)).toEqual(['spice', 'fear']);
    const edited = { ...fear, note: 'fridge' };
    expect(withQuote([spice, fear], edited)).toEqual([spice, edited]);
  });

  it('removes quotes', () => {
    expect(withoutQuote([spice, fear], 'spice')).toEqual([fear]);
  });
});
