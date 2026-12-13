import {
  estimatedPercentage,
  locationsList,
  parseEpubLocations,
  sectionAt,
  settleEpubPosition,
} from '../epubPosition';

const known = { fraction: 0.54, page: 794, totalPages: 1477 };

describe('settleEpubPosition', () => {
  it('takes the exact position once the pages are known', () => {
    expect(
      settleEpubPosition({ percentage: 0.55, pages: { page: 800, totalPages: 1477 } }, known),
    ).toEqual({ fraction: 0.55, page: 800, totalPages: 1477 });
  });

  it('uses the estimate while the book is still being paginated', () => {
    expect(settleEpubPosition({ percentage: 0.52, pages: null }, known)).toEqual({
      fraction: 0.52,
      page: null,
      totalPages: null,
    });
  });

  it('keeps the known position while there is not even an estimate', () => {
    expect(settleEpubPosition({ percentage: null, pages: null }, known)).toEqual(known);
  });
});

describe('estimatedPercentage', () => {
  it('places the position by chapter and page within the chapter', () => {
    expect(estimatedPercentage({ section: 50, sections: 100, page: 3, pages: 5 })).toBe(0.504);
  });

  it('is unknown without the number of chapters', () => {
    expect(estimatedPercentage({ section: 50, sections: 0, page: 3, pages: 5 })).toBeNull();
  });

  it('survives missing page counts and stays inside the book', () => {
    expect(estimatedPercentage({ section: 10, sections: 100, page: 0, pages: 0 })).toBe(0.1);
    expect(estimatedPercentage({ section: 99, sections: 100, page: 5, pages: 5 })).toBe(0.998);
  });
});

describe('sectionAt', () => {
  it('finds the chapter for a percentage and stays inside the book', () => {
    expect(sectionAt(0.5, 100)).toBe(50);
    expect(sectionAt(1, 100)).toBe(99);
    expect(sectionAt(-1, 100)).toBe(0);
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

describe('locationsList', () => {
  it('accepts the JSON text the reader hands out as well as a list', () => {
    const list = ['epubcfi(/6/2!/4/1:0)'];
    expect(locationsList(JSON.stringify(list))).toEqual(list);
    expect(locationsList(list)).toEqual(list);
    expect(locationsList('garbage')).toBeNull();
  });
});
