import { EPUB_TAKE_SELECTION, selectionAction } from '../epubSelectionAction';

type Take = (rendition: unknown) => { cfi: string; text: string } | null;

const takeSelection = new Function(`${EPUB_TAKE_SELECTION}; return takeSelection;`)() as Take;

function contentsWith(text: string) {
  const range = { id: text };
  const selection = {
    rangeCount: text ? 1 : 0,
    isCollapsed: !text,
    toString: () => text,
    getRangeAt: () => range,
    removeAllRanges: jest.fn(),
  };
  return {
    selection,
    contents: {
      window: { getSelection: () => selection },
      cfiFromRange: (r: { id: string }) => `epubcfi(${r.id})`,
    },
  };
}

describe('taking the EPUB selection', () => {
  it('returns the selected text with its CFI and clears it', () => {
    const empty = contentsWith('');
    const chosen = contentsWith('a whole page of text');
    const rendition = { getContents: () => [empty.contents, chosen.contents] };
    expect(takeSelection(rendition)).toEqual({
      cfi: 'epubcfi(a whole page of text)',
      text: 'a whole page of text',
    });
    expect(chosen.selection.removeAllRanges).toHaveBeenCalled();
  });

  it('returns nothing when no text is selected', () => {
    expect(takeSelection({ getContents: () => [contentsWith('').contents] })).toBeNull();
  });
});

describe('reading a selection action message', () => {
  it('accepts copy and quote actions with text', () => {
    expect(
      selectionAction({ type: 'dreadSelectionAction', action: 'copy', cfi: 'c', text: 't' }),
    ).toEqual({ action: 'copy', cfi: 'c', text: 't' });
    expect(
      selectionAction({ type: 'dreadSelectionAction', action: 'quote', cfi: 'c', text: 't' }),
    ).toEqual({ action: 'quote', cfi: 'c', text: 't' });
  });

  it('ignores other messages and empty selections', () => {
    expect(selectionAction({ type: 'dreadSelection', active: true })).toBeNull();
    expect(
      selectionAction({ type: 'dreadSelectionAction', action: 'copy', cfi: 'c', text: '  ' }),
    ).toBeNull();
    expect(
      selectionAction({ type: 'dreadSelectionAction', action: 'delete', cfi: 'c', text: 't' }),
    ).toBeNull();
  });
});
