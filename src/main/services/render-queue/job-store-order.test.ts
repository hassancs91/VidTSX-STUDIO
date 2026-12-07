// T17 against real SQL: the screen order and its pages, the reorder save as
// one transaction (a forced failure halfway leaves nothing saved), and the
// source and caller name kept across a reopen.

import { describe, expect, it } from 'vitest';
import { openTestDb } from './sqlite-test-adapter';
import { runMigrations } from './migrations/run-migrations';
import { RenderJobStore } from './job-store';
import { compareScreenOrder } from './job-order';
import type { RenderQueueJob } from '../../../shared/ipc/types';

function job(id: string, over: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id, fileName: `${id}.tsx`, filePath: `D:/w/${id}.tsx`, compositionId: id, outputPath: `D:/out/${id}.mp4`,
    codec: 'h264', width: 100, height: 100, fps: 30, status: 'queued', progress: 0, framesRendered: 0,
    totalFrames: 0, createdAt: 1, ...over,
  };
}

function freshStore(): { store: RenderJobStore; db: ReturnType<typeof openTestDb> } {
  const db = openTestDb();
  runMigrations(db);
  return { store: new RenderJobStore(db), db };
}

function seed(store: RenderJobStore): void {
  store.put(job('done-old', { status: 'done', completedAt: 10 }));
  store.put(job('low', { priority: 0 }));
  store.put(job('n1'));
  store.put(job('run', { status: 'rendering', startedAt: 5 }));
  store.put(job('high', { priority: 2 }));
  store.put(job('n2'));
  store.put(job('fail-new', { status: 'error', completedAt: 20 }));
}

const SCREEN = ['run', 'high', 'n1', 'n2', 'low', 'fail-new', 'done-old'];

describe('RenderJobStore pages (T17)', () => {
  it('lists in screen order: running, waiting by priority then position, finished newest first', () => {
    const { store } = freshStore();
    seed(store);
    expect(store.page(0, 100).map((j) => j.id)).toEqual(SCREEN);
    // The SQL order and the pure rule agree.
    expect([...store.list()].sort(compareScreenOrder).map((j) => j.id)).toEqual(SCREEN);
  });

  it('returns one page at a time and counts every row', () => {
    const { store } = freshStore();
    seed(store);
    expect(store.count()).toBe(7);
    expect(store.page(0, 3).map((j) => j.id)).toEqual(SCREEN.slice(0, 3));
    expect(store.page(3, 3).map((j) => j.id)).toEqual(SCREEN.slice(3, 6));
    expect(store.page(6, 3).map((j) => j.id)).toEqual(SCREEN.slice(6));
    expect(store.page(9, 3)).toEqual([]);
  });

  it('swaps two positions in one save', () => {
    const { store } = freshStore();
    seed(store);
    const n1 = store.get('n1')!;
    const n2 = store.get('n2')!;
    store.swapPositions({ a: { id: 'n2', position: n1.position }, b: { id: 'n1', position: n2.position } });
    expect(store.page(0, 3).map((j) => j.id)).toEqual(['run', 'high', 'n2']);
  });

  it('keeps neither step when the second step of a reorder fails', () => {
    const { store, db } = freshStore();
    seed(store);
    const before = store.list().map((j) => [j.id, j.position]);
    // Force the second UPDATE to fail inside the transaction.
    db.exec(`CREATE TRIGGER fail_n1 BEFORE UPDATE OF position ON render_queue
             WHEN OLD.id = 'n1' BEGIN SELECT RAISE(ABORT, 'forced failure'); END`);
    const n1 = store.get('n1')!;
    const n2 = store.get('n2')!;
    expect(() =>
      store.swapPositions({ a: { id: 'n2', position: n1.position }, b: { id: 'n1', position: n2.position } }),
    ).toThrow(/forced failure/);
    expect(store.list().map((j) => [j.id, j.position])).toEqual(before);
  });

  it('keeps neither step when one of the two jobs is gone', () => {
    const { store } = freshStore();
    seed(store);
    const before = store.list().map((j) => [j.id, j.position]);
    expect(() => store.swapPositions({ a: { id: 'n1', position: 99 }, b: { id: 'missing', position: 1 } })).toThrow();
    expect(store.list().map((j) => [j.id, j.position])).toEqual(before);
  });

  it('stores the source and an outside caller name; quotes stay plain text', () => {
    const { store } = freshStore();
    const name = "bot'); DROP TABLE render_queue; --";
    store.put(job('o', { source: 'outside', callerName: name }));
    store.put(job('s', { exportEngine: 'remotion' }));
    store.put(job('t'));
    expect(store.get('o')).toMatchObject({ source: 'outside', callerName: name });
    expect(store.get('s')?.source).toBe('studio');
    expect(store.get('t')?.source).toBe('tsx-creator');
  });

  it('keeps the kind and frame of a still job (T15)', () => {
    const { store } = freshStore();
    store.put(job('s', { kind: 'still', stillFrame: 42 }));
    store.put(job('r'));
    expect(store.get('s')).toMatchObject({ kind: 'still', stillFrame: 42 });
    expect(store.get('r')).toMatchObject({ kind: 'render' });
    expect(store.get('r')?.stillFrame).toBeUndefined();
  });
});
