import { ApiError } from '../api/client';
import type { Progress, PutProgressResult } from '../api/types';
import { carryJump } from './payload';

export type ProgressQueue = Readonly<Record<string, Progress>>;

export type Conflict = { bookId: string; progress: Progress };

export type FlushResult = {
  remaining: ProgressQueue;
  conflicts: Conflict[];
  saved: string[];
};

const isNewer = (a: Progress, b: Progress | undefined) =>
  !b || Date.parse(a.updatedAt) >= Date.parse(b.updatedAt);

export function enqueue(queue: ProgressQueue, bookId: string, progress: Progress): ProgressQueue {
  const previous = queue[bookId];
  return isNewer(progress, previous)
    ? { ...queue, [bookId]: carryJump(previous, progress) }
    : queue;
}

const isPermanentFailure = (e: unknown) =>
  e instanceof ApiError && e.status >= 400 && e.status < 500;

export async function flushQueue(
  queue: ProgressQueue,
  put: (bookId: string, progress: Progress) => Promise<PutProgressResult>,
): Promise<FlushResult> {
  const remaining: Record<string, Progress> = { ...queue };
  const conflicts: Conflict[] = [];
  const saved: string[] = [];

  for (const [bookId, progress] of Object.entries(queue)) {
    try {
      const result = await put(bookId, progress);
      delete remaining[bookId];
      if (result.status === 'conflict') conflicts.push({ bookId, progress: result.progress });
      else saved.push(bookId);
    } catch (e) {
      if (isPermanentFailure(e)) {
        delete remaining[bookId];
        continue;
      }
      break;
    }
  }

  return { remaining, conflicts, saved };
}
