import { coverPalette, COVER_PALETTES, initials } from '../covers';

describe('coverPalette', () => {
  it('is deterministic for a title', () => {
    expect(coverPalette('Dune')).toEqual(coverPalette('Dune'));
  });

  it('always returns one of the defined palettes', () => {
    for (const title of ['', 'a', 'Der Steppenwolf', 'The Left Hand of Darkness']) {
      expect(COVER_PALETTES).toContainEqual(coverPalette(title));
    }
  });

  it('spreads different titles over several palettes', () => {
    const titles = Array.from({ length: 40 }, (_, i) => `Book ${i}`);
    const used = new Set(titles.map((t) => coverPalette(t).bg));
    expect(used.size).toBeGreaterThan(3);
  });
});

describe('initials', () => {
  it('takes the first letters of the first two words', () => {
    expect(initials('the left hand of darkness')).toBe('TL');
    expect(initials('Dune')).toBe('D');
    expect(initials('  ')).toBe('?');
  });
});
