import type { StatsDay } from './api/types';

export type HeatCell = { date: string; pages: number; seconds: number; level: number };
export type HeatWeek = (HeatCell | null)[];
export type RangeKey = '7d' | '30d' | '12m' | 'year' | 'all';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

function parseDay(day: string): Date {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y ?? 1970, (m ?? 1) - 1, d ?? 1));
}

export function formatDay(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export function addDays(day: string, days: number): string {
  const date = parseDay(day);
  date.setUTCDate(date.getUTCDate() + days);
  return formatDay(date);
}

export function localToday(now: Date = new Date()): string {
  const offset = now.getTimezoneOffset() * 60000;
  return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function levelFor(pages: number, max: number): number {
  if (pages <= 0 || max <= 0) return 0;
  return Math.min(4, Math.max(1, Math.ceil((pages / max) * 4)));
}

export function heatmapGrid(days: readonly StatsDay[], end: string, weeks = 53): HeatWeek[] {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const max = days.reduce((m, d) => Math.max(m, d.pages), 0);
  const weekday = (parseDay(end).getUTCDay() + 6) % 7;
  const start = addDays(end, -weekday - (weeks - 1) * 7);
  return Array.from({ length: weeks }, (_, w) =>
    Array.from({ length: 7 }, (_, d) => {
      const date = addDays(start, w * 7 + d);
      if (date > end) return null;
      const day = byDate.get(date);
      const pages = day?.pages ?? 0;
      return { date, pages, seconds: day?.seconds ?? 0, level: levelFor(pages, max) };
    }),
  );
}

export function monthLabels(grid: readonly HeatWeek[]): { column: number; label: string }[] {
  const labels: { column: number; label: string }[] = [];
  let previous = -1;
  grid.forEach((week, column) => {
    const first = week.find((cell) => cell !== null);
    if (!first) return;
    const month = parseDay(first.date).getUTCMonth();
    if (month !== previous) labels.push({ column, label: MONTHS[month] ?? '' });
    previous = month;
  });
  return labels;
}

export function rangeFor(key: RangeKey, today: string): { from: string; to: string } {
  switch (key) {
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case '12m':
      return { from: addDays(today, -364), to: today };
    case 'year':
      return { from: `${today.slice(0, 4)}-01-01`, to: today };
    case 'all': {
      const date = parseDay(today);
      date.setUTCFullYear(date.getUTCFullYear() - 3);
      return { from: addDays(formatDay(date), 1), to: today };
    }
  }
}

export function formatDuration(seconds: number): string {
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function totalPages(days: readonly StatsDay[]): number {
  return days.reduce((sum, day) => sum + day.pages, 0);
}
