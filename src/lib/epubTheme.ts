import type { Palette } from '../theme/tokens';

export type EpubThemeRules = Record<string, Record<string, string>>;

export function epubTheme(palette: Palette): EpubThemeRules {
  return {
    body: {
      background: `${palette.bg} !important`,
      color: `${palette.ink} !important`,
      'font-family': 'Georgia, "Iowan Old Style", serif',
      'line-height': '1.6',
    },
    'p, li, h1, h2, h3, h4, h5, h6, span, div, blockquote': {
      color: `${palette.ink} !important`,
      background: 'transparent !important',
    },
    'a, a:visited': { color: `${palette.accent} !important` },
    '::selection': { background: `${palette.accent}55` },
  };
}
