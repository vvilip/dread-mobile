import { dark, light, sepia } from '../../theme/tokens';
import { epubTheme } from '../epubTheme';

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
