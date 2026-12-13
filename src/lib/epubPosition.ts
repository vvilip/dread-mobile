export type EpubPosition = { fraction: number; page: number | null; totalPages: number | null };

export function settleEpubPosition(
  next: { percentage: number | null; pages: { page: number; totalPages: number } | null },
  known: EpubPosition,
): EpubPosition {
  if (next.pages && next.percentage !== null) {
    return { fraction: next.percentage, page: next.pages.page, totalPages: next.pages.totalPages };
  }
  if (next.percentage !== null) return { fraction: next.percentage, page: null, totalPages: null };
  return known;
}

export function estimatedPercentage({
  section,
  sections,
  page,
  pages,
}: {
  section: number;
  sections: number;
  page: number;
  pages: number;
}): number | null {
  if (sections <= 0) return null;
  const within = pages > 0 ? Math.max(0, page - 1) / pages : 0;
  const raw = (section + within) / sections;
  return Math.round(Math.min(1, Math.max(0, raw)) * 10_000) / 10_000;
}

export function sectionAt(percentage: number, sections: number): number {
  const clamped = Math.min(1, Math.max(0, percentage));
  return Math.min(sections - 1, Math.max(0, Math.floor(clamped * sections)));
}

export function parseEpubLocations(text: string): string[] | null {
  try {
    return locationsList(JSON.parse(text) as unknown);
  } catch {
    return null;
  }
}

export function locationsList(value: unknown): string[] | null {
  if (typeof value === 'string') return parseEpubLocations(value);
  if (!Array.isArray(value) || value.length === 0) return null;
  return value.every((entry) => typeof entry === 'string') ? (value as string[]) : null;
}
