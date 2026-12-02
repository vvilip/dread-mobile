import { classifyTap, pdfLayout, zoneAt } from '../tapZones';

const start = { x: 100, y: 300, time: 1000 };

describe('classifyTap', () => {
  it('turns back on the left edge', () => {
    expect(classifyTap(start, { x: 102, y: 301, time: 1120 }, 400)).toBe('prev');
  });

  it('turns forward on the right edge', () => {
    expect(classifyTap({ x: 350, y: 300, time: 0 }, { x: 350, y: 300, time: 100 }, 400)).toBe(
      'next',
    );
  });

  it('opens the chrome in the middle', () => {
    expect(classifyTap({ x: 200, y: 300, time: 0 }, { x: 201, y: 299, time: 100 }, 400)).toBe(
      'center',
    );
  });

  it('ignores swipes', () => {
    expect(classifyTap(start, { x: 160, y: 300, time: 1150 }, 400)).toBeNull();
  });

  it('ignores long presses', () => {
    expect(classifyTap(start, { x: 100, y: 300, time: 1700 }, 400)).toBeNull();
  });
});

describe('pdfLayout', () => {
  it('pages horizontally and fits the whole page in portrait', () => {
    expect(pdfLayout(390, 844)).toEqual({ horizontal: true, paging: true, fitPolicy: 2 });
  });

  it('scrolls vertically at full width in landscape', () => {
    expect(pdfLayout(844, 390)).toEqual({ horizontal: false, paging: false, fitPolicy: 0 });
  });
});

describe('zoneAt', () => {
  it('maps a horizontal fraction of the screen to a zone', () => {
    expect(zoneAt(0.1)).toBe('prev');
    expect(zoneAt(0.5)).toBe('center');
    expect(zoneAt(0.9)).toBe('next');
  });
});
