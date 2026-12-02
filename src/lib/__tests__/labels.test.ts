import type { Book } from '../api/types';
import {
  epubPages,
  highlightParts,
  positionLabel,
  progressSummary,
  registrationHint,
} from '../labels';

const base: Book = {
  id: 'b',
  title: 'Dune',
  author: null,
  format: 'PDF',
  sizeBytes: 1,
  sha256: 'x',
  hasCover: false,
  status: 'READING',
  finishedAt: null,
  pageCount: null,
  createdAt: '2026-11-01T00:00:00.000Z',
  updatedAt: '2026-11-01T00:00:00.000Z',
  progress: null,
};

describe('positionLabel', () => {
  it('shows pages and percent when pages are known', () => {
    expect(positionLabel({ page: 28, totalPages: 102, percentage: 0.27 })).toBe(
      'Page 28 of 102 · 27%',
    );
  });
  it('falls back to percent while pages are unknown', () => {
    expect(positionLabel({ percentage: 0.132 })).toBe('13%');
  });
});

describe('progressSummary', () => {
  it('is "Not started" without progress', () => {
    expect(progressSummary(base)).toBe('Not started');
  });
  it('uses progress page and book page count', () => {
    expect(
      progressSummary({
        ...base,
        pageCount: 412,
        progress: {
          locator: 'epubcfi(/6/4)',
          percentage: 0.3,
          updatedAt: '2026-11-25T00:00:00.000Z',
          device: 'Web',
          page: 42,
          totalPages: 412,
        },
      }),
    ).toBe('Page 42 of 412 · 30%');
  });
  it('reads the page from a PDF locator', () => {
    expect(
      progressSummary({
        ...base,
        progress: {
          locator: 'page:42',
          percentage: 0.3,
          updatedAt: '2026-11-25T00:00:00.000Z',
          device: null,
        },
      }),
    ).toBe('Page 42 · 30%');
  });
});

describe('epubPages', () => {
  it('derives 1-based pages from locations', () => {
    expect(epubPages(102, 27)).toEqual({ page: 28, totalPages: 102 });
    expect(epubPages(102, 500)).toEqual({ page: 102, totalPages: 102 });
  });
  it('is null while locations are not generated', () => {
    expect(epubPages(0, 3)).toBeNull();
  });
});

describe('highlightParts', () => {
  it('marks case-insensitive matches of every term', () => {
    expect(highlightParts('The Adventures of Sherlock Holmes', 'sher hol')).toEqual([
      { text: 'The Adventures of ', match: false },
      { text: 'Sher', match: true },
      { text: 'lock ', match: false },
      { text: 'Hol', match: true },
      { text: 'mes', match: false },
    ]);
  });
  it('returns the whole text without a query', () => {
    expect(highlightParts('Dune', '  ')).toEqual([{ text: 'Dune', match: false }]);
  });
});

describe('registrationHint', () => {
  it('explains that sign-ups are closed', () => {
    expect(registrationHint(false)).toBe(
      'New accounts are closed on this server. Sign in with an existing account or ask the server owner.',
    );
  });

  it('stays quiet while registration is open', () => {
    expect(registrationHint(true)).toBeNull();
  });
});
