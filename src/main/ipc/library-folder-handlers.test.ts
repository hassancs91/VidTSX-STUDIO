import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({
  service: { check: vi.fn(), start: vi.fn(), look: vi.fn(() => ({ root: 'D:\\lib' })) },
  restart: vi.fn(),
  create: vi.fn(),
  openPath: vi.fn(),
  root: vi.fn(() => 'D:\\lib'),
}));
vi.mock('electron', () => ({ shell: { openPath: h.openPath }, app: { getPath: () => '', isPackaged: false } }));
vi.mock('../services/library/library-folder-app', () => ({ librarySwitch: h.service, restartForLibraryFolder: h.restart }));
vi.mock('../services/library/library-paths', () => ({ getLibraryRoot: h.root }));
vi.mock('../services/library/library-root-check', () => ({ createLibraryFolder: h.create }));
vi.mock('../utils/open-dialog', () => ({ showOpenDialogForSender: vi.fn() }));

const handlers = await import('./library-folder-handlers');
const { LibraryCopyError } = await import('../services/library/library-copy-errors');
const { LibraryFolderMissingError } = await import('../services/library/library-dir');
const event = {} as IpcMainInvokeEvent;

beforeEach(() => { vi.clearAllMocks(); });

describe('library folder calls', () => {
  it.each([undefined, {}, { path: 5 }, { path: '  ' }, { path: 'x'.repeat(2_000) }])('refuse the bad path %j before doing anything', async (data) => {
    expect((await handlers.handleLibraryFolderCheck(event, data as never)).success).toBe(false);
    expect((await handlers.handleLibraryFolderCreate(event, data as never)).success).toBe(false);
    expect((await handlers.handleLibraryFolderSwitch(event, { ...data, mode: 'copy' } as never)).success).toBe(false);
    expect(h.service.check).not.toHaveBeenCalled();
    expect(h.create).not.toHaveBeenCalled();
    expect(h.service.start).not.toHaveBeenCalled();
  });

  it('refuse an unknown mode', async () => {
    expect((await handlers.handleLibraryFolderSwitch(event, { path: 'D:\\x', mode: 'move' } as never)).success).toBe(false);
    expect(h.service.start).not.toHaveBeenCalled();
  });

  it('start a change and answer with the state', async () => {
    expect(await handlers.handleLibraryFolderSwitch(event, { path: 'D:\\x', mode: 'copy' })).toEqual({ success: true, state: { root: 'D:\\lib' } });
    expect(h.service.start).toHaveBeenCalledWith('D:\\x', 'copy');
  });

  it('pass on a plain reason, and hide a raw error', async () => {
    h.service.start.mockRejectedValueOnce(new LibraryCopyError('Plain reason.'));
    expect(await handlers.handleLibraryFolderSwitch(event, { path: 'D:\\x', mode: 'use' })).toEqual({ success: false, error: 'Plain reason.' });
    h.service.start.mockRejectedValueOnce(new Error('EIO: raw'));
    expect((await handlers.handleLibraryFolderSwitch(event, { path: 'D:\\x', mode: 'use' })).error).not.toContain('EIO');
  });

  it('create only a folder that could then be used', async () => {
    h.service.check.mockResolvedValueOnce({ path: 'D:\\x', kind: 'missing', problem: 'Inside the library.' });
    await handlers.handleLibraryFolderCreate(event, { path: 'D:\\x' });
    expect(h.create).not.toHaveBeenCalled();
    h.service.check.mockResolvedValueOnce({ path: 'D:\\x', kind: 'missing' }).mockResolvedValueOnce({ path: 'D:\\x', kind: 'empty' });
    expect((await handlers.handleLibraryFolderCreate(event, { path: 'D:\\x' })).check?.kind).toBe('empty');
    expect(h.create).toHaveBeenCalledWith('D:\\x');
  });

  it('restart by force only when asked to', async () => {
    h.restart.mockResolvedValue({ success: true });
    await handlers.handleLibraryFolderRestart(event, undefined);
    await handlers.handleLibraryFolderRestart(event, { force: true });
    expect(h.restart.mock.calls).toEqual([[false], [true]]);
  });

  it('say when the folder to open is missing', async () => {
    h.root.mockImplementationOnce(() => { throw new LibraryFolderMissingError('E:\\lib'); });
    expect((await handlers.handleLibraryFolderOpen()).error).toContain("can't be found");
    expect(h.openPath).not.toHaveBeenCalled();
  });
});
