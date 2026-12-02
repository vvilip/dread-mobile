import { buildProgress } from '../sync/payload';

describe('buildProgress', () => {
  it('includes page and total pages and clamps the percentage', () => {
    expect(
      buildProgress({
        locator: 'page:5',
        percentage: 1.2,
        page: 5,
        totalPages: 5,
        device: 'Pixel 9',
        now: new Date('2026-11-26T10:00:00.000Z'),
      }),
    ).toEqual({
      locator: 'page:5',
      percentage: 1,
      updatedAt: '2026-11-26T10:00:00.000Z',
      device: 'Pixel 9',
      page: 5,
      totalPages: 5,
    });
  });

  it('sends nulls when pages are unknown', () => {
    expect(
      buildProgress({
        locator: 'epubcfi(/6/2)',
        percentage: -0.1,
        device: 'Pixel 9',
        now: new Date('2026-11-26T10:00:00.000Z'),
      }),
    ).toMatchObject({ percentage: 0, page: null, totalPages: null });
  });
});

describe('buildProgress jumps', () => {
  it('marks scrubber and sync jumps', () => {
    expect(
      buildProgress({ locator: 'page:80', percentage: 0.8, device: 'Pixel', jumped: true }),
    ).toMatchObject({ jumped: true });
  });

  it('omits the flag for normal page turns', () => {
    expect(
      buildProgress({ locator: 'page:2', percentage: 0.02, device: 'Pixel' }),
    ).not.toHaveProperty('jumped');
  });
});
