import type { Book } from './api/types';
import { parseLocator } from './sync/locator';

type Position = { page?: number | null; totalPages?: number | null; percentage: number };

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

export function positionLabel({ page, totalPages, percentage }: Position): string {
  return page && totalPages
    ? `Page ${page} of ${totalPages} · ${percent(percentage)}`
    : percent(percentage);
}

export function progressSummary(book: Book): string {
  const progress = book.progress;
  if (!progress) return 'Not started';
  const parsed = parseLocator(progress.locator);
  const page = progress.page ?? (parsed?.kind === 'page' ? parsed.page : null);
  const total = book.pageCount ?? progress.totalPages ?? null;
  if (!page) return percent(progress.percentage);
  return total
    ? `Page ${page} of ${total} · ${percent(progress.percentage)}`
    : `Page ${page} · ${percent(progress.percentage)}`;
}

export function epubPages(
  totalLocations: number,
  locationIndex: number,
): { page: number; totalPages: number } | null {
  if (totalLocations <= 0) return null;
  return {
    page: Math.min(totalLocations, Math.max(1, locationIndex + 1)),
    totalPages: totalLocations,
  };
}

export type HighlightPart = { text: string; match: boolean };

const escapeRegExp = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export function highlightParts(text: string, query: string): HighlightPart[] {
  const terms = query.split(/\s+/).filter(Boolean).map(escapeRegExp);
  if (terms.length === 0) return [{ text, match: false }];
  const pattern = new RegExp(`(${terms.join('|')})`, 'gi');
  return text
    .split(pattern)
    .map((part, index) => ({ text: part, match: index % 2 === 1 }))
    .filter((part) => part.text.length > 0);
}

export function registrationHint(registrationOpen: boolean): string | null {
  return registrationOpen
    ? null
    : 'New accounts are closed on this server. Sign in with an existing account or ask the server owner.';
}
