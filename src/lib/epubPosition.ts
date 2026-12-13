export type EpubPosition = { fraction: number; page: number | null; totalPages: number | null };

export function settleEpubPosition(
  next: { percentage: number; pages: { page: number; totalPages: number } | null },
  known: EpubPosition,
): EpubPosition {
  if (!next.pages) return known;
  return { fraction: next.percentage, page: next.pages.page, totalPages: next.pages.totalPages };
}

export function parseEpubLocations(text: string): string[] | null {
  try {
    const parsed: unknown = JSON.parse(text);
    if (!Array.isArray(parsed) || parsed.length === 0) return null;
    return parsed.every((entry) => typeof entry === 'string') ? (parsed as string[]) : null;
  } catch {
    return null;
  }
}
