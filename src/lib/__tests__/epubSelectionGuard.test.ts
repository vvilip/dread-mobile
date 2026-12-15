import { EPUB_PAGE_SNAP, EPUB_SCROLL_LOCK, EPUB_SELECTION_GUARD } from '../epubSelectionGuard';

type Point = [string, number];
type Selection = {
  rangeCount: number;
  isCollapsed: boolean;
  anchorNode: string;
  anchorOffset: number;
  focusNode: string;
  focusOffset: number;
  setBaseAndExtent: jest.Mock;
};
type Install = (doc: unknown, visible: (node: string, offset: number) => boolean) => void;

const install = new Function(`${EPUB_SELECTION_GUARD}; return installSelectionGuard;`)() as Install;

const onPage = (node: string) => node.startsWith('page');

function guardedPage() {
  let onChange = () => {};
  const selection: Selection = {
    rangeCount: 0,
    isCollapsed: true,
    anchorNode: '',
    anchorOffset: 0,
    focusNode: '',
    focusOffset: 0,
    setBaseAndExtent: jest.fn(),
  };
  const doc = {
    getSelection: () => selection,
    addEventListener: (_: string, handler: () => void) => {
      onChange = handler;
    },
  };
  install(doc, onPage);
  const select = (anchor: Point, focus: Point) => {
    Object.assign(selection, {
      rangeCount: 1,
      isCollapsed: false,
      anchorNode: anchor[0],
      anchorOffset: anchor[1],
      focusNode: focus[0],
      focusOffset: focus[1],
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
  it('lets a selection grow across lines and paragraphs of the visible page', () => {
    const { selection, select } = guardedPage();
    select(['page-p3', 40], ['page-p3', 45]);
    select(['page-p3', 40], ['page-p4', 200]);
    select(['page-p3', 40], ['page-p1', 10]);
    select(['page-p3', 40], ['page-p5', 375]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });

  it('restores the last selection when its end suddenly jumps off the page', () => {
    const { selection, select } = guardedPage();
    select(['page-p3', 40], ['page-p4', 200]);
    select(['page-p3', 40], ['chapter-start', 0]);
    expect(selection.setBaseAndExtent).toHaveBeenCalledWith('page-p3', 40, 'page-p4', 200);
  });

  it('does not bring back a selection the reader cleared', () => {
    const { selection, select, clear } = guardedPage();
    select(['page-p3', 40], ['page-p4', 200]);
    clear();
    select(['page-p3', 0], ['chapter-start', 0]);
    expect(selection.setBaseAndExtent).not.toHaveBeenCalled();
  });
});

type Bound = { comparePoint: (node: string, offset: number) => number };
type Visible = (rendition: unknown, contents: unknown) => (node: string, offset: number) => boolean;

const onVisiblePage = new Function(`${EPUB_SELECTION_GUARD}; return onVisiblePage;`)() as Visible;

const order = ['earlier', 'first', 'middle', 'last', 'later'];
const bound = (at: string): Bound => ({
  comparePoint: (node) => Math.sign(order.indexOf(node) - order.indexOf(at)),
});
const shown = (start: string, end: string) => ({ start: { cfi: start }, end: { cfi: end } });
const contents = { range: (cfi: string) => bound(cfi) };

describe('EPUB visible page', () => {
  it('accepts points between the first and last character of the page', () => {
    const visible = onVisiblePage({ location: shown('first', 'last') }, contents);
    expect(['first', 'middle', 'last'].map((node) => visible(node, 0))).toEqual([true, true, true]);
    expect(visible('earlier', 0)).toBe(false);
    expect(visible('later', 0)).toBe(false);
  });

  it('judges by the page the reader turned to, not by where a selection drag scrolled', () => {
    const rendition = {
      location: shown('first', 'last'),
      currentLocation: () => shown('earlier', 'earlier'),
    };
    expect(onVisiblePage(rendition, contents)('middle', 0)).toBe(true);
  });

  it('accepts everything while the page is not known yet', () => {
    expect(onVisiblePage({}, contents)('earlier', 0)).toBe(true);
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

type Styled = { style: { overflow?: string; transform?: string } };
type Container = Styled & { scrollLeft: number; offsetWidth: number; children: Styled[] };
type Lock = (container: Container) => () => void;

const lockScroll = new Function(`${EPUB_SCROLL_LOCK}; return lockScroll;`)() as Lock;

function pageContainer(scrollLeft: number) {
  const reads: string[] = [];
  const view: Styled = { style: {} };
  const container = {
    style: { overflow: 'hidden' } as Styled['style'],
    children: [view],
    _left: scrollLeft,
    get scrollLeft() {
      return this._left;
    },
    set scrollLeft(value: number) {
      this._left = this.style.overflow === 'hidden' ? value : 0;
    },
    get offsetWidth() {
      reads.push('layout');
      return 412;
    },
  };
  return { container, view, reads };
}

describe('EPUB scroll lock while selecting', () => {
  it('freezes the page in place so the selection drag cannot scroll it', () => {
    const { container, view } = pageContainer(824);
    lockScroll(container);
    expect(container.style.overflow).toBe('clip');
    expect(container.scrollLeft).toBe(0);
    expect(view.style.transform).toBe('translateX(-824px)');
  });

  it('puts the page back where it was when the selection ends', () => {
    const { container, view, reads } = pageContainer(824);
    const unlock = lockScroll(container);
    unlock();
    expect(container.style.overflow).toBe('hidden');
    expect(view.style.transform).toBe('');
    expect(reads).toEqual(['layout']);
    expect(container.scrollLeft).toBe(824);
  });
});
