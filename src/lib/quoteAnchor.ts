export type PdfAnchor = { page: number; start: number; end: number };
export type QuoteAnchor = ({ kind: 'pdf' } & PdfAnchor) | { kind: 'epub'; cfi: string };
export type NodePoint = { index: number; offset: number };
export type PointBias = 'start' | 'end';

const PDF_ANCHOR = /^pdf:(\d+):(\d+)-(\d+)$/;

export function formatPdfAnchor({ page, start, end }: PdfAnchor): string {
  return `pdf:${page}:${start}-${end}`;
}

export function parseQuoteAnchor(anchor: string): QuoteAnchor | null {
  const pdf = PDF_ANCHOR.exec(anchor);
  if (pdf) {
    const page = Number(pdf[1]);
    const start = Number(pdf[2]);
    const end = Number(pdf[3]);
    return page >= 1 && start < end ? { kind: 'pdf', page, start, end } : null;
  }
  if (anchor.startsWith('epubcfi(') && anchor.endsWith(')')) return { kind: 'epub', cfi: anchor };
  return null;
}

export function pointAtOffset(
  lengths: readonly number[],
  offset: number,
  bias: PointBias,
): NodePoint | null {
  let first = -1;
  let last = -1;
  for (let i = 0; i < lengths.length; i++) {
    if ((lengths[i] ?? 0) > 0) {
      if (first < 0) first = i;
      last = i;
    }
  }
  if (first < 0) return null;
  if (offset <= 0) return { index: first, offset: 0 };
  let before = 0;
  for (let i = first; i <= last; i++) {
    const length = lengths[i] ?? 0;
    if (length === 0) continue;
    const after = before + length;
    if (offset < after || (offset === after && (bias === 'end' || i === last))) {
      return { index: i, offset: offset - before };
    }
    before = after;
  }
  return { index: last, offset: lengths[last] ?? 0 };
}

export function offsetAtPoint(lengths: readonly number[], point: NodePoint): number {
  let total = 0;
  for (let i = 0; i < point.index; i++) total += lengths[i] ?? 0;
  return total + point.offset;
}

export function clampPdfSpan(
  start: number,
  end: number,
  total: number,
): { start: number; end: number } | null {
  const from = Math.max(0, Math.min(start, end));
  const to = Math.min(total, Math.max(start, end));
  return from < to ? { start: from, end: to } : null;
}
