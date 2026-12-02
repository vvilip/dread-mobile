import type { Progress } from '../api/types';

type Input = {
  locator: string;
  percentage: number;
  page?: number | null;
  totalPages?: number | null;
  device: string | null;
  jumped?: boolean;
  now?: Date;
};

export function buildProgress({
  locator,
  percentage,
  page = null,
  totalPages = null,
  device,
  jumped = false,
  now = new Date(),
}: Input): Progress {
  return {
    locator,
    percentage: Math.max(0, Math.min(1, percentage)),
    updatedAt: now.toISOString(),
    device,
    page,
    totalPages,
    ...(jumped ? { jumped: true } : {}),
  };
}

export function carryJump(previous: Progress | undefined, next: Progress): Progress {
  return previous?.jumped && !next.jumped ? { ...next, jumped: true } : next;
}
