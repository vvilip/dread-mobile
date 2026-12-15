import { dark, light, sepia } from '../../theme/tokens';
import { epubTheme, highlightStyle, highlightStyleScript } from '../epubTheme';

const shape = (theme: Record<string, Record<string, string>>) =>
  Object.entries(theme).map(([selector, rules]) => [selector, Object.keys(rules).sort()]);

describe('epubTheme', () => {
  it('sets the same selectors and properties for every palette so a later theme fully overrides an earlier one', () => {
    expect(shape(epubTheme(light, 100))).toEqual(shape(epubTheme(dark, 100)));
    expect(shape(epubTheme(sepia, 100))).toEqual(shape(epubTheme(dark, 100)));
  });

  it('forces background and text colors', () => {
    expect(epubTheme(dark, 100).body).toMatchObject({
      background: `${dark.bg} !important`,
      color: `${dark.ink} !important`,
    });
  });

  it('lays out the first page in the reader font size so opening a book does not reflow it away from the saved spot', () => {
    expect(epubTheme(light, 120).body?.['font-size']).toBe('120%');
  });
});

describe('highlightStyle', () => {
  it('multiplies a soft accent tint over light pages', () => {
    expect(highlightStyle(light)).toEqual({ color: light.accent, opacity: 0.3, blend: 'multiply' });
    expect(highlightStyle(sepia)).toEqual({ color: sepia.accent, opacity: 0.3, blend: 'multiply' });
  });

  it('screens the tint over dark pages so it stays visible', () => {
    expect(highlightStyle(dark)).toEqual({ color: dark.accent, opacity: 0.42, blend: 'screen' });
  });

  it('builds a script that applies the blend mode to epub highlights', () => {
    const script = highlightStyleScript(highlightStyle(dark));
    expect(script).toContain('.epubjs-hl{mix-blend-mode:screen !important}');
    expect(script.trim().endsWith('true;')).toBe(true);
  });
});
