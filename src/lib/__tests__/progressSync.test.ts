import { NetworkError } from '../api/client';
import type { Progress } from '../api/types';
import type { ProgressQueue } from '../sync/progressQueue';
import { createProgressSync, type PutProgress } from '../sync/progressSync';

function p(locator: string, updatedAt = '2026-11-25T10:00:00.000Z'): Progress {
  return { locator, percentage: 0.5, updatedAt, device: 'iPhone' };
}

function memoryStore(initial: ProgressQueue = {}) {
  let value = initial;
  return {
    load: jest.fn(async () => value),
    save: jest.fn(async (q: ProgressQueue) => {
      value = q;
    }),
    get value() {
      return value;
    },
  };
}

function storageStore() {
  let raw = '{}';
  return {
    load: async () => JSON.parse(raw) as ProgressQueue,
    save: async (q: ProgressQueue) => {
      raw = JSON.stringify(q);
    },
    get value() {
      return JSON.parse(raw) as ProgressQueue;
    },
  };
}

const saved: PutProgress = async (_id, progress) => ({ status: 'saved', progress });

async function settle() {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

describe('progress sync', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('debounces rapid reports into a single write of the latest position', async () => {
    const put = jest.fn(saved);
    const sync = createProgressSync({ put, store: memoryStore(), debounceMs: 1500 });

    sync.report('b1', p('page:1', '2026-11-25T10:00:00.000Z'));
    jest.advanceTimersByTime(500);
    sync.report('b1', p('page:2', '2026-11-25T10:00:01.000Z'));
    jest.advanceTimersByTime(1000);
    sync.report('b1', p('page:3', '2026-11-25T10:00:02.000Z'));
    expect(put).not.toHaveBeenCalled();

    jest.advanceTimersByTime(1500);
    await settle();

    expect(put).toHaveBeenCalledTimes(1);
    expect(put).toHaveBeenCalledWith('b1', p('page:3', '2026-11-25T10:00:02.000Z'));
  });

  it('persists the queue while offline and flushes it later', async () => {
    const store = memoryStore();
    let online = false;
    const put = jest.fn<ReturnType<PutProgress>, Parameters<PutProgress>>(async (_id, progress) => {
      if (!online) throw new NetworkError('offline');
      return { status: 'saved', progress };
    });
    const sync = createProgressSync({ put, store, debounceMs: 1500 });

    sync.report('b1', p('page:7'));
    jest.advanceTimersByTime(1500);
    await settle();
    expect(store.value).toEqual({ b1: p('page:7') });

    online = true;
    await sync.flush();
    expect(store.value).toEqual({});
    expect(put).toHaveBeenCalledTimes(2);
  });

  it('notifies about conflicts with the server position', async () => {
    const newer = p('page:42', '2026-11-25T12:00:00.000Z');
    const onConflict = jest.fn();
    const sync = createProgressSync({
      put: async () => ({ status: 'conflict', progress: newer }),
      store: memoryStore(),
      onConflict,
    });

    sync.report('b1', p('page:7'));
    await sync.flush();

    expect(onConflict).toHaveBeenCalledWith('b1', newer);
  });

  it('flush writes pending debounced reports immediately', async () => {
    const put = jest.fn(saved);
    const sync = createProgressSync({ put, store: memoryStore(), debounceMs: 1500 });

    sync.report('b1', p('page:9'));
    await sync.flush();

    expect(put).toHaveBeenCalledWith('b1', p('page:9'));
  });

  it('flushes entries left over from a previous session', async () => {
    const put = jest.fn(saved);
    const store = memoryStore({ b9: p('page:4') });
    const sync = createProgressSync({ put, store });

    await sync.flush();

    expect(put).toHaveBeenCalledWith('b9', p('page:4'));
    expect(store.value).toEqual({});
  });

  it('does not run overlapping flushes', async () => {
    let release: () => void = () => {};
    const put = jest.fn(
      (_id: string, progress: Progress) =>
        new Promise<Awaited<ReturnType<PutProgress>>>((resolve) => {
          release = () => resolve({ status: 'saved', progress });
        }),
    );
    const sync = createProgressSync({ put, store: memoryStore({ b1: p('page:1') }) });

    const first = sync.flush();
    const second = sync.flush();
    await settle();
    release();
    await Promise.all([first, second]);

    expect(put).toHaveBeenCalledTimes(1);
  });

  it('empties the stored queue once the server took a position, like it does with real device storage', async () => {
    const put = jest.fn(saved);
    const store = storageStore();
    const sync = createProgressSync({ put, store, debounceMs: 1500 });

    sync.report('b1', { ...p('cfi:jump', '2026-11-25T10:00:00.000Z'), jumped: true });
    jest.advanceTimersByTime(1500);
    await settle();
    expect(store.value).toEqual({});

    sync.report('b1', p('cfi:turned', '2026-11-25T10:00:30.000Z'));
    jest.advanceTimersByTime(1500);
    await settle();
    expect(put).toHaveBeenCalledTimes(2);
    expect(put.mock.calls[1]?.[1].jumped).toBeUndefined();
    expect(store.value).toEqual({});
  });
});
