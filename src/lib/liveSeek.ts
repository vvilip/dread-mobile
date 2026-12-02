type Options<T> = { minIntervalMs: number; same?: (a: T, b: T) => boolean };

export type LiveSeeker<T> = { offer: (target: T, now: number) => boolean; reset: () => void };

export function createLiveSeeker<T>({
  minIntervalMs,
  same = Object.is,
}: Options<T>): LiveSeeker<T> {
  let last: { target: T; at: number } | null = null;
  return {
    offer(target, now) {
      if (last && (same(last.target, target) || now - last.at < minIntervalMs)) return false;
      last = { target, at: now };
      return true;
    },
    reset() {
      last = null;
    },
  };
}
