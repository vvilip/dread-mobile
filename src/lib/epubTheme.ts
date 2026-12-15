import { dark, type Palette } from '../theme/tokens';

export type EpubThemeRules = Record<string, Record<string, string>>;

export function epubTheme(palette: Palette, fontSize: number): EpubThemeRules {
  return {
    body: {
      'font-size': `${fontSize}%`,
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

export type HighlightStyle = { color: string; opacity: number; blend: 'multiply' | 'screen' };

export function highlightStyle(palette: Palette): HighlightStyle {
  return palette.bg === dark.bg
    ? { color: palette.accent, opacity: 0.42, blend: 'screen' }
    : { color: palette.accent, opacity: 0.3, blend: 'multiply' };
}

export function highlightStyleScript({ blend }: HighlightStyle): string {
  const css = `.epubjs-hl{mix-blend-mode:${blend} !important}`;
  return `(function(){var s=document.getElementById('dread-highlights');if(!s){s=document.createElement('style');s.id='dread-highlights';document.head.appendChild(s);}s.textContent=${JSON.stringify(css)};})();true;`;
}
