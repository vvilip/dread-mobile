import type { NewQuote, Quote } from './api/types';
import { parseQuoteAnchor, type PdfAnchor } from './quoteAnchor';

const MAX_TEXT = 5000;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type QuoteFilter = { book: string | null; query: string };
export type QuoteBook = { key: string; title: string; author: string | null; count: number };
export type PdfHighlight = PdfAnchor & { id: string };
export type EpubHighlight = { id: string; cfi: string };

export function quoteBookKey(quote: Quote): string {
  return quote.bookId ?? `deleted:${quote.bookTitle}\u0000${quote.bookAuthor ?? ''}`;
}

const newestFirst = (a: Quote, b: Quote) => Date.parse(b.createdAt) - Date.parse(a.createdAt);

export function filterQuotes(quotes: readonly Quote[], { book, query }: QuoteFilter): Quote[] {
  const terms = query.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  return quotes
    .filter((quote) => book === null || quoteBookKey(quote) === book)
    .filter((quote) => {
      if (terms.length === 0) return true;
      const haystack = [quote.text, quote.note, quote.bookTitle, quote.bookAuthor]
        .filter(Boolean)
        .join('\n')
        .toLocaleLowerCase();
      return terms.every((term) => haystack.includes(term));
    })
    .sort(newestFirst);
}

export function quoteBooks(quotes: readonly Quote[]): QuoteBook[] {
  const books = new Map<string, QuoteBook>();
  for (const quote of quotes) {
    const key = quoteBookKey(quote);
    const known = books.get(key);
    if (known) known.count++;
    else books.set(key, { key, title: quote.bookTitle, author: quote.bookAuthor, count: 1 });
  }
  return [...books.values()].sort((a, b) => a.title.localeCompare(b.title));
}

function shortDate(iso: string): string {
  const date = new Date(iso);
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function quoteMeta(quote: Quote): string {
  const where =
    quote.page !== null
      ? `Page ${quote.page}`
      : quote.percentage !== null
        ? `${Math.round(quote.percentage * 100)}%`
        : null;
  const date = shortDate(quote.createdAt);
  return where ? `${where} · ${date}` : date;
}

export function pdfHighlights(quotes: readonly Quote[]): PdfHighlight[] {
  return quotes.flatMap((quote) => {
    const anchor = parseQuoteAnchor(quote.anchor);
    return anchor?.kind === 'pdf'
      ? [{ id: quote.id, page: anchor.page, start: anchor.start, end: anchor.end }]
      : [];
  });
}

export function epubHighlights(quotes: readonly Quote[]): EpubHighlight[] {
  return quotes.flatMap((quote) => {
    const anchor = parseQuoteAnchor(quote.anchor);
    return anchor?.kind === 'epub' ? [{ id: quote.id, cfi: anchor.cfi }] : [];
  });
}

export function cleanQuoteText(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

type QuoteDraft = {
  bookId: string;
  text: string;
  anchor: string;
  page: number | null;
  percentage: number | null;
};

export function newQuote({ bookId, text, anchor, page, percentage }: QuoteDraft): NewQuote {
  const body: NewQuote = { bookId, text: cleanQuoteText(text).slice(0, MAX_TEXT), anchor };
  if (page !== null) body.page = page;
  if (percentage !== null) body.percentage = Math.min(1, Math.max(0, percentage));
  return body;
}

export function shareText(quote: Quote): string {
  const source = quote.bookAuthor ? `${quote.bookTitle}, ${quote.bookAuthor}` : quote.bookTitle;
  return `“${quote.text}”\n— ${source}`;
}

export function withQuote(quotes: readonly Quote[], quote: Quote): Quote[] {
  return quotes.some((q) => q.id === quote.id)
    ? quotes.map((q) => (q.id === quote.id ? quote : q))
    : [quote, ...quotes];
}

export function withoutQuote(quotes: readonly Quote[], id: string): Quote[] {
  return quotes.filter((q) => q.id !== id);
}
