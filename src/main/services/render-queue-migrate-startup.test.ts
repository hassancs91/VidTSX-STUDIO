// T95: a render-queue database that cannot be opened or migrated never stops
// the app from opening; the failure is logged with its detail.
import { describe, it, expect, vi, beforeEach } from 'vitest';

const logged = vi.hoisted(() => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }));

vi.mock('electron', () => ({ app: { getPath: () => '' } }));
vi.mock('../../logging/log-engine', () => ({ logEngine: { createLogger: () => logged } }));
vi.mock('./render-queue-db', () => ({
  getDb: () => {
    throw new Error('file is not a database');
  },
  historyIsEmpty: () => true,
  seedHistoryFromQueue: () => 0,
}));

const { migrateRenderQueue, migrateRenderQueueAtStartup } = await import('./render-queue-migrate');

beforeEach(() => {
  logged.error.mockClear();
});

describe('migrateRenderQueueAtStartup', () => {
  it('reports a usable queue when the migration runs', async () => {
    expect(await migrateRenderQueueAtStartup(async () => {})).toBe(true);
    expect(logged.error).not.toHaveBeenCalled();
  });

  it('lets startup go on when the database is damaged, and logs the detail', async () => {
    // The real step: getDb throws as it does on a damaged render.db.
    await expect(migrateRenderQueue()).rejects.toThrow('file is not a database');
    await expect(migrateRenderQueueAtStartup()).resolves.toBe(false);
    expect(logged.error).toHaveBeenCalledTimes(1);
    const [message, err] = logged.error.mock.calls[0];
    expect(message).toMatch(/could not be opened or migrated/);
    expect((err as Error).message).toBe('file is not a database');
  });

  it('lets startup go on when a migration throws (a full disk)', async () => {
    const ok = await migrateRenderQueueAtStartup(async () => {
      throw new Error('SQLITE_FULL: database or disk is full');
    });
    expect(ok).toBe(false);
    expect(logged.error).toHaveBeenCalledTimes(1);
  });
});
