import {
  fitScale,
  positionInPages,
  renderScale,
  scrollTargetFor,
  layoutIsCurrent,
  pagedPosition,
  selectionScrollCorrection,
  type PageBox,
} from '../pdfGeometry';

describe('fitScale', () => {
  it('fits the whole page on screen when paging', () => {
    expect(fitScale({ width: 600, height: 800 }, { width: 390, height: 844 }, true)).toBeCloseTo(
      0.65,
    );
  });

  it('fills the width when scrolling', () => {
    expect(fitScale({ width: 600, height: 800 }, { width: 844, height: 390 }, false)).toBeCloseTo(
      844 / 600,
    );
  });
});

const pages: PageBox[] = [
  { top: 0, height: 1000 },
  { top: 1008, height: 1000 },
  { top: 2016, height: 500 },
];

describe('positionInPages', () => {
  it('finds the page under the viewport top and how far it is scrolled in', () => {
    expect(positionInPages(pages, 1508)).toEqual({ page: 2, offset: 0.5 });
  });

  it('counts the gap below a page as the end of that page', () => {
    expect(positionInPages(pages, 1004)).toEqual({ page: 1, offset: 1 });
  });

  it('clamps above the first and below the last page', () => {
    expect(positionInPages(pages, -20)).toEqual({ page: 1, offset: 0 });
    expect(positionInPages(pages, 9999)).toEqual({ page: 3, offset: 1 });
  });
});

describe('scrollTargetFor', () => {
  it('scrolls to the page top plus the offset', () => {
    expect(scrollTargetFor(pages, 2, 0.25)).toBe(1258);
  });

  it('clamps unknown pages', () => {
    expect(scrollTargetFor(pages, 9, 0)).toBe(2016);
    expect(scrollTargetFor(pages, 0, 0)).toBe(0);
  });
});

describe('renderScale', () => {
  it('renders sharp at device pixel ratio and zoom', () => {
    expect(
      renderScale({ dpr: 3, zoom: 2, cssWidth: 390, cssHeight: 520, maxPixels: 16_000_000 }),
    ).toBe(6);
  });

  it('caps the canvas size to protect memory', () => {
    const scale = renderScale({
      dpr: 3,
      zoom: 4,
      cssWidth: 390,
      cssHeight: 520,
      maxPixels: 4_000_000,
    });
    expect(390 * 520 * scale * scale).toBeLessThanOrEqual(4_000_000 + 1);
    expect(scale).toBeGreaterThan(1);
  });
});

describe('pagedPosition', () => {
  it('keeps the in-page offset while staying on the same page', () => {
    expect(pagedPosition({ page: 8, offset: 0.641 }, 8, null)).toEqual({ page: 8, offset: 0.641 });
  });

  it('starts at the top after turning the page', () => {
    expect(pagedPosition({ page: 8, offset: 0.641 }, 9, null)).toEqual({ page: 9, offset: 0 });
  });

  it('uses the zoomed viewport offset when the page is zoomed', () => {
    expect(pagedPosition({ page: 8, offset: 0.641 }, 8, 0.2)).toEqual({ page: 8, offset: 0.2 });
  });
});

describe('layoutIsCurrent', () => {
  it('accepts measurements taken with the laid-out viewport', () => {
    expect(layoutIsCurrent({ width: 390, height: 844 }, { width: 390, height: 844 })).toBe(true);
  });

  it('rejects measurements taken mid-rotation', () => {
    expect(layoutIsCurrent({ width: 390, height: 844 }, { width: 844, height: 844 })).toBe(false);
  });
});

describe('selectionScrollCorrection', () => {
  it('leaves the scroller alone while nothing is selected', () => {
    expect(selectionScrollCorrection(null, 3 * 390, 390)).toBeNull();
  });

  it('leaves the scroller alone while it still shows the locked page', () => {
    expect(selectionScrollCorrection(20, 19 * 390, 390)).toBeNull();
    expect(selectionScrollCorrection(20, 19 * 390 + 0.5, 390)).toBeNull();
  });

  it('snaps back when a selection drags the scroller to another page', () => {
    expect(selectionScrollCorrection(20, 0, 390)).toBe(19 * 390);
    expect(selectionScrollCorrection(20, 20 * 390, 390)).toBe(19 * 390);
  });

  it('snaps back from a partial auto-scroll toward the next page', () => {
    expect(selectionScrollCorrection(20, 19 * 390 + 40, 390)).toBe(19 * 390);
  });
});
