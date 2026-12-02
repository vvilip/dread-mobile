import { curtain, initialCurtain } from '../reloadCurtain';

describe('reload curtain', () => {
  it('covers the reader until the first render', () => {
    const state = initialCurtain('paged');
    expect(state.covered).toBe(true);
    expect(curtain(state, { type: 'loaded' }).covered).toBe(false);
  });

  it('covers again when the layout switches, e.g. on rotation', () => {
    const loaded = curtain(initialCurtain('paged'), { type: 'loaded' });
    const rotated = curtain(loaded, { type: 'layout', key: 'scroll' });
    expect(rotated).toEqual({ key: 'scroll', covered: true });
    expect(curtain(rotated, { type: 'loaded' }).covered).toBe(false);
  });

  it('stays uncovered when the layout key does not change', () => {
    const loaded = curtain(initialCurtain('paged'), { type: 'loaded' });
    expect(curtain(loaded, { type: 'layout', key: 'paged' })).toBe(loaded);
  });
});
