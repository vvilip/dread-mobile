import { EPUB_EXACT_DISPLAY, initialDisplayScript } from '../epubDisplay';

type Rendition = {
  display: (target?: string) => Promise<string>;
  getContents: () => unknown[];
  hooks: { content: { register: (hook: unknown) => void } };
};

function fakeRendition() {
  const calls: (string | undefined)[] = [];
  const rendition: Rendition = {
    display: (target?: string) => {
      calls.push(target);
      return Promise.resolve(`shown ${target}`);
    },
    getContents: () => [],
    hooks: { content: { register: () => undefined } },
  };
  return { rendition, calls };
}

const exactDisplay = new Function(`${EPUB_EXACT_DISPLAY}; return exactDisplay;`)() as (
  rendition: Rendition,
) => void;

describe('exact EPUB display', () => {
  it('repeats a jump to a CFI once the chapter is laid out, so long chapters do not stop pages short', async () => {
    const { rendition, calls } = fakeRendition();
    exactDisplay(rendition);
    await rendition.display('epubcfi(/6/98!/4/2/124/4/1:838)');
    expect(calls).toEqual(['epubcfi(/6/98!/4/2/124/4/1:838)', 'epubcfi(/6/98!/4/2/124/4/1:838)']);
  });

  it('jumps to chapter starts only once', async () => {
    const { rendition, calls } = fakeRendition();
    exactDisplay(rendition);
    await rendition.display('text/chapter-47.xhtml');
    expect(calls).toEqual(['text/chapter-47.xhtml']);
  });

  it('wraps a rendition only once', async () => {
    const { rendition, calls } = fakeRendition();
    exactDisplay(rendition);
    exactDisplay(rendition);
    await rendition.display('epubcfi(/6/2!/4/1:0)');
    expect(calls).toHaveLength(2);
  });
});

describe('opening at the saved position', () => {
  it('jumps to the saved CFI through the exact display', async () => {
    const { rendition, calls } = fakeRendition();
    new Function('rendition', initialDisplayScript('epubcfi(/6/98!/4/2/124/4/1:838)'))(rendition);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(calls).toEqual(['epubcfi(/6/98!/4/2/124/4/1:838)', 'epubcfi(/6/98!/4/2/124/4/1:838)']);
  });

  it('stays on the first page when there is no saved position', () => {
    const { rendition, calls } = fakeRendition();
    new Function('rendition', initialDisplayScript(undefined))(rendition);
    expect(calls).toEqual([]);
  });

  it('keeps a hostile CFI from breaking out of the script', () => {
    const { rendition, calls } = fakeRendition();
    new Function('rendition', initialDisplayScript("x'); throw new Error('boom'); ('"))(rendition);
    expect(calls).toEqual(["x'); throw new Error('boom'); ('"]);
  });
});

type Position = { left: number; top: number };
type FakeContents = {
  locationOf: (target: string) => Position;
  range: (cfi: string) => { startContainer: unknown; startOffset: number };
  document: { createRange: () => unknown };
};

const exactPosition = new Function(`${EPUB_EXACT_DISPLAY}; return exactPosition;`)() as (
  contents: FakeContents,
) => void;

function pageBoundaryContents() {
  const node = { nodeType: 3, textContent: 'she said, or irregularity' };
  const measured: number[] = [];
  class Contents {
    document = {
      createRange: () => {
        let at = 0;
        return {
          setStart: (_: unknown, offset: number) => {
            at = offset;
          },
          setEnd: () => undefined,
          getClientRects: () => {
            measured.push(at);
            return [{ left: at === 9 ? 383 : 429, top: 20 }];
          },
        };
      },
    };
    locationOf(_target: string): Position {
      return { left: 383, top: 20 };
    }
    range() {
      return { startContainer: node, startOffset: 9 };
    }
  }
  return { contents: new Contents(), measured };
}

describe('exact EPUB position', () => {
  it('measures the first visible character, not a line-end space that hangs on the previous page', () => {
    const { contents, measured } = pageBoundaryContents();
    exactPosition(contents);
    expect(contents.locationOf('epubcfi(/6/100!/4/2/8/3:9)')).toEqual({ left: 429, top: 20 });
    expect(measured).toEqual([10]);
  });

  it('leaves chapter targets to epub.js', () => {
    const { contents, measured } = pageBoundaryContents();
    exactPosition(contents);
    expect(contents.locationOf('text/chapter-48.xhtml')).toEqual({ left: 383, top: 20 });
    expect(measured).toEqual([]);
  });
});
