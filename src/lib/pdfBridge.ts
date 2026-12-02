export type ViewerTheme = 'light' | 'dark' | 'sepia';

export type ViewerCommand =
  | { type: 'goTo'; page: number; offset: number }
  | { type: 'turn'; delta: 1 | -1 }
  | { type: 'theme'; background: string; mode: ViewerTheme };

export type ViewerEvent =
  | { type: 'ready'; totalPages: number }
  | { type: 'position'; page: number; offset: number; totalPages: number }
  | { type: 'tap'; x: number }
  | { type: 'error'; message: string };

const LINE_SEPARATOR = new RegExp(String.fromCharCode(0x2028), 'g');
const PARAGRAPH_SEPARATOR = new RegExp(String.fromCharCode(0x2029), 'g');

export function encodeViewerCommand(command: ViewerCommand): string {
  const json = JSON.stringify(command)
    .replace(/</g, '\\u003c')
    .replace(LINE_SEPARATOR, '\\u2028')
    .replace(PARAGRAPH_SEPARATOR, '\\u2029');
  return `window.dreadViewer&&window.dreadViewer.receive(${json});true;`;
}

const isPositiveInt = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 1;
const isFraction = (v: unknown): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= 0 && v <= 1;

export function decodeViewerEvent(raw: string): ViewerEvent | null {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!data || typeof data !== 'object') return null;
  const event = data as Record<string, unknown>;
  switch (event.type) {
    case 'ready':
      return isPositiveInt(event.totalPages)
        ? { type: 'ready', totalPages: event.totalPages }
        : null;
    case 'position':
      return isPositiveInt(event.page) &&
        isFraction(event.offset) &&
        isPositiveInt(event.totalPages)
        ? {
            type: 'position',
            page: event.page,
            offset: event.offset,
            totalPages: event.totalPages,
          }
        : null;
    case 'tap':
      return isFraction(event.x) ? { type: 'tap', x: event.x } : null;
    case 'error':
      return typeof event.message === 'string' ? { type: 'error', message: event.message } : null;
    default:
      return null;
  }
}
