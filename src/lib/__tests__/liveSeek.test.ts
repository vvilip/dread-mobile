import { createLiveSeeker } from '../liveSeek';

describe('live seeker', () => {
  it('seeks immediately on the first move', () => {
    const seeker = createLiveSeeker<number>({ minIntervalMs: 60 });
    expect(seeker.offer(5, 0)).toBe(true);
  });

  it('skips targets it already sought', () => {
    const seeker = createLiveSeeker<number>({ minIntervalMs: 60 });
    seeker.offer(5, 0);
    expect(seeker.offer(5, 200)).toBe(false);
  });

  it('throttles rapid changes', () => {
    const seeker = createLiveSeeker<number>({ minIntervalMs: 60 });
    seeker.offer(5, 0);
    expect(seeker.offer(6, 30)).toBe(false);
    expect(seeker.offer(7, 70)).toBe(true);
  });

  it('treats near-equal targets as the same', () => {
    const seeker = createLiveSeeker<number>({
      minIntervalMs: 0,
      same: (a, b) => Math.abs(a - b) < 0.01,
    });
    seeker.offer(0.5, 0);
    expect(seeker.offer(0.505, 10)).toBe(false);
    expect(seeker.offer(0.52, 20)).toBe(true);
  });

  it('starts fresh after a reset', () => {
    const seeker = createLiveSeeker<number>({ minIntervalMs: 60 });
    seeker.offer(5, 0);
    seeker.reset();
    expect(seeker.offer(5, 10)).toBe(true);
  });
});
