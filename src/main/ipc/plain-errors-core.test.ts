// Plain-wording P2 core area tests (internal/release-1.6.2/PLAN.md Item 5):
// Each converted area (Studio import/export, render queue & bundler, updates)
// returns plain text for known failures, returns its fallback and logs the full
// error for unknown failures, and never leaks raw stack traces or file paths.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';
import { UserError } from '../../shared/errors';
import { EXPORT_ENGINES } from '../../shared/studio/export-engines';

const mocks = vi.hoisted(() => ({
  logError: vi.fn(),
  logWarn: vi.fn(),
  bundleComposition: vi.fn(),
  invalidateCache: vi.fn(),
  checkForUpdates: vi.fn(),
  downloadUpdate: vi.fn(),
  getUpdaterState: vi.fn(() => ({ status: 'idle' })),
  listCreatorProjects: vi.fn(),
  importShot: vi.fn(),
}));

vi.mock('electron', () => ({
  dialog: { showOpenDialog: vi.fn(), showSaveDialog: vi.fn() },
  shell: { openPath: vi.fn(), showItemInFolder: vi.fn() },
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    error: (...args: unknown[]) => mocks.logError(...args),
    warn: (...args: unknown[]) => mocks.logWarn(...args),
    info: vi.fn(),
    createLogger: () => ({
      debug: vi.fn(),
      info: vi.fn(),
      warn: (...args: unknown[]) => mocks.logWarn(...args),
      error: (...args: unknown[]) => mocks.logError(...args),
    }),
  },
}));
vi.mock('../services/remotion-bundler', () => ({
  bundleComposition: (...args: unknown[]) => mocks.bundleComposition(...args),
  invalidateCache: (...args: unknown[]) => mocks.invalidateCache(...args),
}));
vi.mock('../services/updater/updater-service', () => ({
  cancelDownload: vi.fn(),
  checkForUpdates: (...args: unknown[]) => mocks.checkForUpdates(...args),
  downloadUpdate: (...args: unknown[]) => mocks.downloadUpdate(...args),
  getUpdaterState: () => mocks.getUpdaterState(),
  installUpdate: vi.fn(),
  setPrefs: vi.fn(),
}));
vi.mock('../services/studio/creator-projects', () => ({
  listCreatorProjects: (...args: unknown[]) => mocks.listCreatorProjects(...args),
}));
vi.mock('../services/studio/shot-import', () => ({
  importShot: (...args: unknown[]) => mocks.importShot(...args),
}));

import { handleBundleCreate } from './bundle-handlers';
import { handleUpdaterCheck, handleUpdaterDownload } from './updater-handlers';
import { handleStudioCreatorProjects } from './studio-shot-handlers';

const evt = {
  sender: { isDestroyed: () => false, send: vi.fn() },
} as unknown as IpcMainInvokeEvent;

beforeEach(() => {
  vi.clearAllMocks();
});

describe('Item 5 P2 core IPC plain errors', () => {
  it('bundler IPC: known UserError passes through; unknown error returns fallback and logs raw error', async () => {
    mocks.bundleComposition.mockRejectedValueOnce(new UserError('That file was moved or deleted.'));
    const known = await handleBundleCreate(evt, { filePath: 'D:/a.tsx' });
    expect(known).toEqual({ success: false, error: 'That file was moved or deleted.' });

    const raw = new Error('webpack EINTERNAL at D:\\secret\\path\\entry.tsx:99');
    mocks.bundleComposition.mockRejectedValueOnce(raw);
    const unknown = await handleBundleCreate(evt, { filePath: 'D:/a.tsx' });
    expect(unknown).toEqual({ success: false, error: 'Could not prepare the video for rendering.' });
    expect(unknown.error).not.toContain('webpack');
    expect(mocks.logError).toHaveBeenCalledWith('Could not prepare the video for rendering.', raw, undefined);
  });

  it('updater IPC: known network error returns plain text; unknown error returns fallback and logs raw error', async () => {
    mocks.checkForUpdates.mockRejectedValueOnce(new Error('getaddrinfo ENOTFOUND github.com'));
    const known = await handleUpdaterCheck(evt, { trigger: 'manual' });
    expect(known.success).toBe(false);
    expect(known.error).toContain('internet connection');

    const raw = new Error('NSIS internal failure at C:\\Users\\Hasan\\AppData');
    mocks.downloadUpdate.mockRejectedValueOnce(raw);
    const unknown = await handleUpdaterDownload();
    expect(unknown.success).toBe(false);
    expect(unknown.error).not.toContain('NSIS');
    expect(unknown.error).not.toContain('AppData');
    expect(mocks.logError).toHaveBeenCalledWith('Updater', 'Update download failed', raw);
  });

  it('Studio import IPC: known disk/permission error returns plain text; unknown error returns fallback and logs raw error', async () => {
    mocks.listCreatorProjects.mockRejectedValueOnce(Object.assign(new Error('EACCES: open C:\\dir'), { code: 'EACCES' }));
    const known = await handleStudioCreatorProjects();
    expect(known.success).toBe(false);
    expect(known.error).toContain('Permission denied');
    expect(known.error).not.toContain('EACCES');

    const raw = new Error('Unexpected JSON token at byte 412 in C:\\Users\\Hasan\\meta.json');
    mocks.listCreatorProjects.mockRejectedValueOnce(raw);
    const unknown = await handleStudioCreatorProjects();
    expect(unknown).toEqual({ success: false, error: 'Could not list your Motion projects.' });
    expect(mocks.logError).toHaveBeenCalledWith('Could not list your Motion projects.', raw, undefined);
  });

  it('Export engine descriptions have no em dashes and no "GPU encoder"', () => {
    for (const engine of EXPORT_ENGINES) {
      expect(engine.description).not.toContain('—');
      expect(engine.description.toLowerCase()).not.toContain('gpu encoder');
    }
    expect(EXPORT_ENGINES.some((e) => e.description.includes('graphics card (faster export)'))).toBe(true);
  });
});
