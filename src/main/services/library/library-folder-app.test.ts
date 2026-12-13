import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ plan: null as unknown, blockers: [] as string[], relaunch: vi.fn(), quit: vi.fn(), later: vi.fn(), begin: vi.fn() }));
vi.mock('electron', () => ({ app: { relaunch: h.relaunch, quit: h.quit, getPath: () => '', isPackaged: false } }));
vi.mock('../settings-db', () => ({ getValue: (key: string) => (key === 'librarySwitchPlan' ? h.plan : undefined), setValue: vi.fn() }));
vi.mock('../updater/update-gate', () => ({ getUpdateBlockers: async () => h.blockers }));
vi.mock('../updater/updater-service', () => ({ keepUpdateForLater: h.later }));
vi.mock('../background', () => ({ beginRestart: h.begin }));

const { restartArgs, restartForLibraryFolder } = await import('./library-folder-app');
const { AUTOSTART_ARG } = await import('../background/start-rules');
const READY = { id: 'a', mode: 'use', from: 'C:\\a', to: 'D:\\b', override: 'D:\\b', status: 'ready' };

beforeEach(() => { vi.clearAllMocks(); h.plan = READY; h.blockers = []; });

describe('restartArgs', () => {
  it('keeps the profile and drops the sign-in flag', () => {
    expect(restartArgs(['app.exe', '--user-data-dir=D:\\p', AUTOSTART_ARG])).toEqual(['--user-data-dir=D:\\p']);
  });
});

describe('restartForLibraryFolder', () => {
  it('restarts once, with no update installing in between', async () => {
    expect(await restartForLibraryFolder(false)).toEqual({ success: true });
    expect(h.later).toHaveBeenCalled();
    expect(h.begin).toHaveBeenCalled();
    expect(h.relaunch).toHaveBeenCalledTimes(1);
    expect(h.quit).toHaveBeenCalledTimes(1);
  });

  it('waits for running work unless forced', async () => {
    h.blockers = ['1 render in progress'];
    expect(await restartForLibraryFolder(false)).toEqual({ success: false, blockers: h.blockers });
    expect(h.quit).not.toHaveBeenCalled();
    expect((await restartForLibraryFolder(true)).success).toBe(true);
  });

  it.each([null, { ...READY, status: 'copying' }, { nonsense: true }])('does nothing when there is no finished change (%j)', async (plan) => {
    h.plan = plan;
    expect((await restartForLibraryFolder(true)).success).toBe(false);
    expect(h.quit).not.toHaveBeenCalled();
  });
});
