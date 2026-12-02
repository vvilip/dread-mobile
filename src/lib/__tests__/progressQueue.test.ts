import { ApiError, NetworkError } from '../api/client';
import type { Progress } from '../api/types';
import { enqueue, flushQueue, type ProgressQueue } from '../sync/progressQueue';

function p(locator: string, updatedAt: string): Progress {
  return { locator, percentage: 0.5, updatedAt, device: 'iPhone' };
}

describe('enqueue', () => {
  it('keeps only the newest entry per book', () => {
    let q: ProgressQueue = {};
    q = enqueue(q, 'b1', p('page:2', '2026-11-25T10:00:00.000Z'));
    q = enqueue(q, 'b1', p('page:5', '2026-11-25T10:05:00.000Z'));
    q = enqueue(q, 'b1', p('page:3', '2026-11-25T10:01:00.000Z'));
    expect(q).toEqual({ b1: p('page:5', '2026-11-25T10:05:00.000Z') });
  });

  it('keeps the jump flag when a newer position replaces a jump', () => {
    let q: ProgressQueue = {};
    q = enqueue(q, 'b1', { ...p('page:100', '2026-11-25T10:00:00.000Z'), jumped: true });
    q = enqueue(q, 'b1', p('page:101', '2026-11-25T10:01:00.000Z'));
    expect(q.b1).toMatchObject({ locator: 'page:101', jumped: true });
  });

  it('does not mutate the input', () => {
    const q: ProgressQueue = {};
    enqueue(q, 'b1', p('page:2', '2026-11-25T10:00:00.000Z'));
    expect(q).toEqual({});
  });
});

describe('flushQueue', () => {
  const a = p('page:2', '2026-11-25T10:00:00.000Z');
  const b = p('page:9', '2026-11-25T10:00:00.000Z');

  it('drops saved entries', async () => {
    const put = jest.fn(async (_id: string, progress: Progress) => ({
      status: 'saved' as const,
      progress,
    }));
    const result = await flushQueue({ b1: a, b2: b }, put);
    expect(result).toEqual({ remaining: {}, conflicts: [], saved: ['b1', 'b2'] });
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('reports conflicts and drops them from the queue', async () => {
    const newer = p('page:42', '2026-11-25T11:00:00.000Z');
    const put = jest.fn(async () => ({ status: 'conflict' as const, progress: newer }));
    const result = await flushQueue({ b1: a }, put);
    expect(result.remaining).toEqual({});
    expect(result.conflicts).toEqual([{ bookId: 'b1', progress: newer }]);
  });

  it('keeps entries that failed because the network is down and stops trying', async () => {
    const put = jest.fn(async () => {
      throw new NetworkError('offline');
    });
    const result = await flushQueue({ b1: a, b2: b }, put);
    expect(result.remaining).toEqual({ b1: a, b2: b });
    expect(put).toHaveBeenCalledTimes(1);
  });

  it('discards entries for books that no longer exist', async () => {
    const put = jest.fn(async () => {
      throw new ApiError(404, 'gone');
    });
    const result = await flushQueue({ b1: a }, put);
    expect(result.remaining).toEqual({});
  });

  it('keeps entries on server errors', async () => {
    const put = jest.fn(async () => {
      throw new ApiError(500, 'boom');
    });
    const result = await flushQueue({ b1: a }, put);
    expect(result.remaining).toEqual({ b1: a });
  });
});
