import type { Progress } from '../api/types';

export type ParsedLocator =
  { kind: 'page'; page: number; offset: number } | { kind: 'cfi'; cfi: string };

const PAGE = /^page:(\d+)(?:@(\d+(?:\.\d+)?))?$/;

export function pdfLocator(page: number, offset = 0): string {
  const base = `page:${Math.max(1, Math.round(page))}`;
  const rounded = Math.round(Math.min(1, Math.max(0, offset)) * 10000) / 10000;
  return rounded > 0 ? `${base}@${rounded}` : base;
}

export function parseLocator(locator: string): ParsedLocator | null {
  const page = PAGE.exec(locator);
  if (page) {
    const n = Number(page[1]);
    const offset = page[2] === undefined ? 0 : Number(page[2]);
    return n >= 1 && offset <= 1 ? { kind: 'page', page: n, offset } : null;
  }
  if (locator.startsWith('epubcfi(')) return { kind: 'cfi', cfi: locator };
  return null;
}

export function describeLocator(progress: Pick<Progress, 'locator' | 'percentage'>): string {
  const parsed = parseLocator(progress.locator);
  if (parsed?.kind === 'page') return `page ${parsed.page}`;
  return `${Math.round(progress.percentage * 100)}%`;
}
