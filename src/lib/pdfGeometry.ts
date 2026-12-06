export type Size = { width: number; height: number };
export type PageBox = { top: number; height: number };
export type PagePosition = { page: number; offset: number };

export function fitScale(page: Size, viewport: Size, paged: boolean): number {
  const byWidth = viewport.width / page.width;
  return paged ? Math.min(byWidth, viewport.height / page.height) : byWidth;
}

export function positionInPages(pages: PageBox[], scrollTop: number): PagePosition {
  const first = pages[0];
  if (!first || scrollTop <= first.top) return { page: 1, offset: 0 };
  for (let i = pages.length - 1; i >= 0; i--) {
    const box = pages[i];
    if (box && scrollTop >= box.top) {
      const offset = Math.min(1, Math.max(0, (scrollTop - box.top) / Math.max(1, box.height)));
      return { page: i + 1, offset: Math.round(offset * 10000) / 10000 };
    }
  }
  return { page: 1, offset: 0 };
}

export function scrollTargetFor(pages: PageBox[], page: number, offset: number): number {
  const box = pages[Math.min(pages.length - 1, Math.max(0, page - 1))];
  if (!box) return 0;
  return box.top + Math.min(1, Math.max(0, offset)) * box.height;
}

type RenderInput = {
  dpr: number;
  zoom: number;
  cssWidth: number;
  cssHeight: number;
  maxPixels: number;
};

export function renderScale({ dpr, zoom, cssWidth, cssHeight, maxPixels }: RenderInput): number {
  const wanted = dpr * Math.max(1, zoom);
  const area = cssWidth * cssHeight;
  const cap = area > 0 ? Math.sqrt(maxPixels / area) : wanted;
  return Math.min(wanted, cap);
}

export function pagedPosition(
  previous: PagePosition,
  page: number,
  zoomedOffset: number | null,
): PagePosition {
  if (zoomedOffset !== null) return { page, offset: zoomedOffset };
  return { page, offset: page === previous.page ? previous.offset : 0 };
}

export function layoutIsCurrent(laidOut: Size, viewport: Size): boolean {
  return laidOut.width === viewport.width && laidOut.height === viewport.height;
}

export function selectionScrollCorrection(
  lockedPage: number | null,
  scrollLeft: number,
  pageWidth: number,
): number | null {
  if (lockedPage === null) return null;
  const target = (lockedPage - 1) * pageWidth;
  return Math.abs(scrollLeft - target) > 1 ? target : null;
}
