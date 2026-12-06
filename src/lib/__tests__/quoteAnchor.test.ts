import {
  clampPdfSpan,
  formatPdfAnchor,
  offsetAtPoint,
  parseQuoteAnchor,
  pointAtOffset,
} from '../quoteAnchor';

describe('formatPdfAnchor', () => {
  it('writes page and character span', () => {
    expect(formatPdfAnchor({ page: 12, start: 30, end: 54 })).toBe('pdf:12:30-54');
  });
});

describe('parseQuoteAnchor', () => {
  it('reads pdf anchors', () => {
    expect(parseQuoteAnchor('pdf:12:30-54')).toEqual({ kind: 'pdf', page: 12, start: 30, end: 54 });
  });

  it('reads epub cfi ranges', () => {
    expect(parseQuoteAnchor('epubcfi(/6/14!/4/2,/1:0,/1:24)')).toEqual({
      kind: 'epub',
      cfi: 'epubcfi(/6/14!/4/2,/1:0,/1:24)',
    });
  });

  it('rejects malformed anchors', () => {
    expect(parseQuoteAnchor('pdf:0:1-2')).toBeNull();
    expect(parseQuoteAnchor('pdf:3:5-5')).toBeNull();
    expect(parseQuoteAnchor('pdf:3:9-4')).toBeNull();
    expect(parseQuoteAnchor('pdf:3:a-4')).toBeNull();
    expect(parseQuoteAnchor('pdf:3:1-4:extra')).toBeNull();
    expect(parseQuoteAnchor('page:3')).toBeNull();
    expect(parseQuoteAnchor('')).toBeNull();
  });
});

describe('pointAtOffset', () => {
  const lengths = [5, 0, 3, 4];

  it('finds the node containing an offset', () => {
    expect(pointAtOffset(lengths, 2, 'start')).toEqual({ index: 0, offset: 2 });
    expect(pointAtOffset(lengths, 6, 'start')).toEqual({ index: 2, offset: 1 });
    expect(pointAtOffset(lengths, 10, 'end')).toEqual({ index: 3, offset: 2 });
  });

  it('puts a start on a node boundary into the next non-empty node', () => {
    expect(pointAtOffset(lengths, 5, 'start')).toEqual({ index: 2, offset: 0 });
    expect(pointAtOffset(lengths, 0, 'start')).toEqual({ index: 0, offset: 0 });
  });

  it('puts an end on a node boundary at the end of the previous node', () => {
    expect(pointAtOffset(lengths, 5, 'end')).toEqual({ index: 0, offset: 5 });
    expect(pointAtOffset(lengths, 8, 'end')).toEqual({ index: 2, offset: 3 });
    expect(pointAtOffset(lengths, 12, 'end')).toEqual({ index: 3, offset: 4 });
  });

  it('clamps offsets outside the text', () => {
    expect(pointAtOffset(lengths, 99, 'end')).toEqual({ index: 3, offset: 4 });
    expect(pointAtOffset(lengths, 99, 'start')).toEqual({ index: 3, offset: 4 });
    expect(pointAtOffset(lengths, -3, 'start')).toEqual({ index: 0, offset: 0 });
  });

  it('has no point without text', () => {
    expect(pointAtOffset([], 0, 'start')).toBeNull();
    expect(pointAtOffset([0, 0], 0, 'end')).toBeNull();
  });
});

describe('offsetAtPoint', () => {
  it('sums the lengths of preceding nodes', () => {
    expect(offsetAtPoint([5, 0, 3, 4], { index: 2, offset: 1 })).toBe(6);
    expect(offsetAtPoint([5, 0, 3, 4], { index: 0, offset: 0 })).toBe(0);
    expect(offsetAtPoint([5, 0, 3, 4], { index: 3, offset: 4 })).toBe(12);
  });

  it('round-trips with pointAtOffset', () => {
    const lengths = [7, 1, 0, 12, 3];
    for (let offset = 0; offset <= 23; offset++) {
      for (const bias of ['start', 'end'] as const) {
        const point = pointAtOffset(lengths, offset, bias);
        expect(point && offsetAtPoint(lengths, point)).toBe(offset);
      }
    }
  });
});

describe('clampPdfSpan', () => {
  it('clamps a span to the page text', () => {
    expect(clampPdfSpan(4, 90, 50)).toEqual({ start: 4, end: 50 });
    expect(clampPdfSpan(-2, 10, 50)).toEqual({ start: 0, end: 10 });
  });

  it('orders reversed spans and rejects empty ones', () => {
    expect(clampPdfSpan(10, 4, 50)).toEqual({ start: 4, end: 10 });
    expect(clampPdfSpan(7, 7, 50)).toBeNull();
    expect(clampPdfSpan(60, 70, 50)).toBeNull();
  });
});
