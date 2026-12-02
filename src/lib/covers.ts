export type CoverPalette = { bg: string; ink: string; accent: string };

export const COVER_PALETTES: readonly CoverPalette[] = [
  { bg: '#E4572E', ink: '#FFF6EE', accent: '#FFD3BF' },
  { bg: '#1F3A5F', ink: '#F2EEE7', accent: '#9CC3E6' },
  { bg: '#2F5D50', ink: '#F4F1E8', accent: '#B9D8C2' },
  { bg: '#6B3E75', ink: '#F7EEF8', accent: '#D9B8E0' },
  { bg: '#C9A227', ink: '#1C1A17', accent: '#5B4636' },
  { bg: '#1C1A17', ink: '#F2EEE7', accent: '#E4572E' },
  { bg: '#8C2F39', ink: '#FBEFEF', accent: '#F2B8BE' },
  { bg: '#D8CBB3', ink: '#1C1A17', accent: '#8C2F39' },
];

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function coverPalette(title: string): CoverPalette {
  return COVER_PALETTES[hash(title) % COVER_PALETTES.length]!;
}

export function initials(title: string): string {
  const letters = title
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('');
  return letters || '?';
}
