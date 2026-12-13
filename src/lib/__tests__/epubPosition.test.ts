import { parseEpubLocations, settleEpubPosition } from '../epubPosition';

const known = { fraction: 0.54, page: 794, totalPages: 1477 };

describe('settleEpubPosition', () => {
  it('keeps the known position while the book is still being paginated', () => {
    expect(settleEpubPosition({ percentage: 0, pages: null }, known)).toEqual(known);
  });

  it('takes the reported position once the pages are known', () => {
    expect(
      settleEpubPosition({ percentage: 0.55, pages: { page: 800, totalPages: 1477 } }, known),
    ).toEqual({ fraction: 0.55, page: 800, totalPages: 1477 });
  });

  it('starts at the beginning when nothing is known yet', () => {
    const nothing = { fraction: 0, page: null, totalPages: null };
    expect(settleEpubPosition({ percentage: 0, pages: null }, nothing)).toEqual(nothing);
  });
});

describe('parseEpubLocations', () => {
  it('reads a saved list of locations', () => {
    const saved = JSON.stringify(['epubcfi(/6/2!/4/1:0)', 'epubcfi(/6/4!/4/1:0)']);
    expect(parseEpubLocations(saved)).toEqual(['epubcfi(/6/2!/4/1:0)', 'epubcfi(/6/4!/4/1:0)']);
  });

  it('rejects anything that is not a non-empty list of locations', () => {
    expect(parseEpubLocations('not json')).toBeNull();
    expect(parseEpubLocations('[]')).toBeNull();
    expect(parseEpubLocations('{"a":1}')).toBeNull();
    expect(parseEpubLocations('[1,2]')).toBeNull();
  });
});
