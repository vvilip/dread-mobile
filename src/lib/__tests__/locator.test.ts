import { describeLocator, parseLocator, pdfLocator } from '../sync/locator';

describe('pdfLocator', () => {
  it('encodes a 1-based page', () => {
    expect(pdfLocator(12)).toBe('page:12');
  });

  it('clamps pages below 1', () => {
    expect(pdfLocator(0)).toBe('page:1');
  });

  it('appends the in-page offset with at most 4 decimals', () => {
    expect(pdfLocator(12, 0.375)).toBe('page:12@0.375');
    expect(pdfLocator(12, 0.123456)).toBe('page:12@0.1235');
  });

  it('omits a zero offset and clamps the offset to the page', () => {
    expect(pdfLocator(3, 0)).toBe('page:3');
    expect(pdfLocator(3, 0.00001)).toBe('page:3');
    expect(pdfLocator(3, 1.7)).toBe('page:3@1');
  });
});

describe('parseLocator', () => {
  it('parses a page locator', () => {
    expect(parseLocator('page:42')).toEqual({ kind: 'page', page: 42, offset: 0 });
  });

  it('parses a page locator with an in-page offset', () => {
    expect(parseLocator('page:12@0.375')).toEqual({ kind: 'page', page: 12, offset: 0.375 });
    expect(parseLocator('page:12@1')).toEqual({ kind: 'page', page: 12, offset: 1 });
  });

  it('rejects malformed offsets', () => {
    expect(parseLocator('page:12@')).toBeNull();
    expect(parseLocator('page:12@abc')).toBeNull();
    expect(parseLocator('page:12@1.5')).toBeNull();
  });

  it('parses an EPUB CFI', () => {
    const cfi = 'epubcfi(/6/4!/4/2/1:0)';
    expect(parseLocator(cfi)).toEqual({ kind: 'cfi', cfi });
  });

  it('rejects garbage', () => {
    expect(parseLocator('page:abc')).toBeNull();
    expect(parseLocator('')).toBeNull();
    expect(parseLocator('page:0')).toBeNull();
  });
});

describe('describeLocator', () => {
  it('names the page for PDFs', () => {
    expect(describeLocator({ locator: 'page:42', percentage: 0.3 })).toBe('page 42');
  });

  it('falls back to the percentage for CFIs', () => {
    expect(describeLocator({ locator: 'epubcfi(/6/4!/4)', percentage: 0.426 })).toBe('43%');
  });
});
