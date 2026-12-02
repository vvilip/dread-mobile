export type TouchPoint = { x: number; y: number; time: number };
export type TapZone = 'prev' | 'center' | 'next';

const EDGE_FRACTION = 0.3;
const MAX_MOVEMENT = 12;
const MAX_DURATION_MS = 350;

export function classifyTap(start: TouchPoint, end: TouchPoint, width: number): TapZone | null {
  const moved = Math.hypot(end.x - start.x, end.y - start.y);
  if (moved > MAX_MOVEMENT || end.time - start.time > MAX_DURATION_MS) return null;
  return zoneAt(end.x / Math.max(1, width));
}

export function zoneAt(fraction: number): TapZone {
  if (fraction < EDGE_FRACTION) return 'prev';
  if (fraction > 1 - EDGE_FRACTION) return 'next';
  return 'center';
}

export type PdfLayout = { horizontal: boolean; paging: boolean; fitPolicy: 0 | 2 };

export function pdfLayout(width: number, height: number): PdfLayout {
  return width > height
    ? { horizontal: false, paging: false, fitPolicy: 0 }
    : { horizontal: true, paging: true, fitPolicy: 2 };
}
