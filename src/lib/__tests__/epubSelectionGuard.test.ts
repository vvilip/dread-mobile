import { EPUB_PAGE_SNAP, EPUB_SELECTION_GUARD } from '../epubSelectionGuard';

type Rect = { left: number; right: number; width: number };
type Selection = {
  rangeCount: number;
  isCollapsed: boolean;
  anchorNode: string;
  anchorOffset: number;
  focusNode: string;
  focusOffset: number;
  rects: Rect[];
  getRangeAt: () => { getClientRects: () => Rect[] };
  setBaseAndExtent: jest.Mock;
};
type Install = (doc: unknown, inside: (rect: Rect) => boolean) => void;

const install = new Function(`${EPUB_SELECTION_GUARD}; return installSelectionGuard;`)() as Install;

const rect = (left: number): Rect => ({ left, right: left + 50, width: 50 });
const visible = (r: Rect) => r.left >= 0 && r.right <= 400;

function guardedPage() {
  let onChange = () => {};
  const selection: Selection = {
    rangeCount: 0,
    isCollapsed: true,
    anchorNode: '',
    anchorOffset: 0,
    focusNode: '',
    focusOffset: 0,
    rects: [],
    getRangeAt: () => ({ getClientRects: () => selection.rects }),
    setBaseAndExtent: jest.fn(),
  };
  const doc = {
    getSelection: () => selection,
    addEventListener: (_: string, handler: () => void) => {
      onChange = handler;
    },
  };
  install(doc, visible);
  const select = (anchor: [string, number], focus: [string, number], rects: Rect[]) => {
    Object.assign(selection, {
      rangeCount: 1,
      isCollapsed: false,
      anchorNode: anchor[0],
      anchorOffset: anchor[1],
      focusNode: focus[0],
      focusOffset: focus[1],
      rects,
    });
    onChange();
  };
  const clear = () => {
    Object.assign(selection, { rangeCount: 0, isCollapsed: true });
    onChange();
  };
  return { selection, select, clear };
}

describe('EPUB selection guard', () => {
  it('keeps a selection that stays on the visible page', () => {
    const { selection, select } = guardedPage();
    select(['a', 2], ['b', 3], [rect(20), rect(20)]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it('restores the last selection when it suddenly reaches back to an earlier page', () => {
    const { selection, select } = guardedPage();
    select(['a', 2], ['b', 3], [rect(20), rect(20)]);
    select(['b', 3], ['chapter-start', 0], [rect(-400), rect(20), rect(20)]);
    expect(selection.setBaseAndExtent).toHaveBeenCalledWith('a', 2, 'b', 3);
  });

  it('ignores empty line boxes outside the page', () => {
    const { selection, select } = guardedPage();
    select(['a', 2], ['b', 3], [rect(20), { left: -400, right: -400, width: 0 }]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it('does not bring back a selection the reader cleared', () => {
    const { selection, select, clear } = guardedPage();
    select(['a', 2], ['b', 3], [rect(20)]);
    clear();
    select(['b', 0], ['chapter-start', 0], [rect(-400)]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });
});

type Snap = (left: number, pageLeft: number, delta: number) => number | null;

const snapTarget = new Function(`${EPUB_PAGE_SNAP}; return snapTarget;`)() as Snap;

describe('EPUB page snap', () => {
  it('pulls a half-scrolled page back onto the current page', () => {
    expect(snapTarget(2160 - 540, 2160, 1080)).toBe(2160);
    expect(snapTarget(2160 + 300, 2160, 1080)).toBe(2160);
  });

  it('leaves whole page turns alone', () => {
    expect(snapTarget(3240, 2160, 1080)).toBeNull();
    expect(snapTarget(0, 2160, 1080)).toBeNull();
    expect(snapTarget(2161, 2160, 1080)).toBeNull();
  });

  it('does nothing before the page width is known', () => {
    expect(snapTarget(500, 0, 0)).toBeNull();
  });
});
