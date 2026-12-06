import { dark, light, sepia } from '../../theme/tokens';
import { epubTheme, highlightStyle, highlightStyleScript } from '../epubTheme';

const shape = (theme: Record<string, Record<string, string>>) =>
  Object.entries(theme).map(([selector, rules]) => [selector, Object.keys(rules).sort()]);

describe('epubTheme', () => {
  it('sets the same selectors and properties for every palette so a later theme fully overrides an earlier one', () => {
    expect(shape(epubTheme(light))).toEqual(shape(epubTheme(dark)));
    expect(shape(epubTheme(sepia))).toEqual(shape(epubTheme(dark)));
  });

  it('forces background and text colors', () => {
    expect(epubTheme(dark).body).toMatchObject({
      background: `${dark.bg} !important`,
      color: `${dark.ink} !important`,
    });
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
