import { formatDuration, heatmapGrid, levelFor, monthLabels, rangeFor, totalPages } from '../stats';

describe('levelFor', () => {
  it('maps pages to five intensity buckets relative to the busiest day', () => {
    expect(levelFor(0, 40)).toBe(0);
    expect(levelFor(1, 40)).toBe(1);
    expect(levelFor(10, 40)).toBe(1);
    expect(levelFor(11, 40)).toBe(2);
    expect(levelFor(30, 40)).toBe(3);
    expect(levelFor(40, 40)).toBe(4);
    expect(levelFor(5, 0)).toBe(0);
  });
});

describe('heatmapGrid', () => {
  it('builds 53 monday-first week columns ending with the week of the end date', () => {
    const grid = heatmapGrid([{ date: '2026-11-25', pages: 12, seconds: 600 }], '2026-11-26');
    expect(grid).toHaveLength(53);
    expect(grid.every((week) => week.length === 7)).toBe(true);
    const last = grid[52]!;
    expect(last[0]?.date).toBe('2026-11-23');
    expect(last[2]).toMatchObject({ date: '2026-11-25', pages: 12, level: 4 });
    expect(last[3]).toMatchObject({ date: '2026-11-26', pages: 0, level: 0 });
    expect(last[4]).toBeNull();
    expect(last[6]).toBeNull();
    expect(grid[0]![0]?.date).toBe('2025-11-24');
  });

  it('respects a custom week count', () => {
    expect(heatmapGrid([], '2026-11-26', 4)).toHaveLength(4);
  });
});

describe('monthLabels', () => {
  it('labels the first column of every month', () => {
    const grid = heatmapGrid([], '2026-11-26', 8);
    expect(monthLabels(grid)).toEqual([
      { column: 0, label: 'Oct' },
      { column: 4, label: 'Nov' },
    ]);
  });
});

describe('rangeFor', () => {
  const today = '2026-11-26';
  it('computes inclusive ranges ending today', () => {
    expect(rangeFor('7d', today)).toEqual({ from: '2026-11-20', to: today });
    expect(rangeFor('30d', today)).toEqual({ from: '2026-10-28', to: today });
    expect(rangeFor('12m', today)).toEqual({ from: '2025-11-27', to: today });
    expect(rangeFor('year', today)).toEqual({ from: '2026-01-01', to: today });
    expect(rangeFor('all', today)).toEqual({ from: '2023-11-27', to: today });
  });
});

describe('formatDuration', () => {
  it('formats reading time compactly', () => {
    expect(formatDuration(0)).toBe('0 min');
    expect(formatDuration(59)).toBe('1 min');
    expect(formatDuration(45 * 60)).toBe('45 min');
    expect(formatDuration(3 * 3600 + 20 * 60)).toBe('3 h 20 min');
    expect(formatDuration(2 * 3600)).toBe('2 h');
  });
});

describe('totalPages', () => {
  it('sums the pages of all days', () => {
    expect(
      totalPages([
        { date: '2026-12-19', pages: 12, seconds: 600 },
        { date: '2026-12-20', pages: 30, seconds: 1500 },
      ]),
    ).toBe(42);
    expect(totalPages([])).toBe(0);
  });
});
