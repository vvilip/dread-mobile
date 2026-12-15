import { carryJump } from './payload';
import type { Progress, PutProgressResult } from '../api/types';
import { enqueue, flushQueue, type ProgressQueue } from './progressQueue';

export type PutProgress = (bookId: string, progress: Progress) => Promise<PutProgressResult>;

export type QueueStore = {
  load: () => Promise<ProgressQueue>;
  save: (queue: ProgressQueue) => Promise<void>;
};

export type ProgressSyncOptions = {
  put: PutProgress;
  store: QueueStore;
  debounceMs?: number;
  onConflict?: (bookId: string, progress: Progress) => void;
  onSaved?: (bookId: string) => void;
};

export type ProgressSync = ReturnType<typeof createProgressSync>;

const sameProgress = (a: Progress | undefined, b: Progress | undefined) =>
  !!a && !!b && a.locator === b.locator && a.updatedAt === b.updatedAt;

export function createProgressSync({
  put,
  store,
  debounceMs = 1500,
  onConflict,
  onSaved,
}: ProgressSyncOptions) {
  const pending = new Map<string, Progress>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let running: Promise<void> | null = null;

  function takePending(): [string, Progress][] {
    timers.forEach(clearTimeout);
    timers.clear();
    const entries = [...pending.entries()];
    pending.clear();
    return entries;
  }

  async function run() {
    let queue = await store.load();
    for (const [bookId, progress] of takePending()) queue = enqueue(queue, bookId, progress);
    await store.save(queue);
    if (Object.keys(queue).length === 0) return;

    const result = await flushQueue(queue, put);
    const latest = await store.load();
    let next: ProgressQueue = { ...latest };
    for (const bookId of Object.keys(queue)) {
      if (!(bookId in result.remaining) && sameProgress(latest[bookId], queue[bookId])) {
        const { [bookId]: _done, ...rest } = next;
        next = rest;
      }
    }
    await store.save(next);
    result.conflicts.forEach((c) => onConflict?.(c.bookId, c.progress));
    result.saved.forEach((id) => onSaved?.(id));
  }

  function flush(): Promise<void> {
    if (running) return running;
    running = run().finally(() => {
      running = null;
    });
    return running;
  }

  function report(bookId: string, progress: Progress) {
    pending.set(bookId, carryJump(pending.get(bookId), progress));
    const existing = timers.get(bookId);
    if (existing) clearTimeout(existing);
    timers.set(
      bookId,
      setTimeout(() => {
        timers.delete(bookId);
        void flush().catch(() => {});
      }, debounceMs),
    );
  }

  function dispose() {
    timers.forEach(clearTimeout);
    timers.clear();
  }

  return { report, flush, dispose };
}
