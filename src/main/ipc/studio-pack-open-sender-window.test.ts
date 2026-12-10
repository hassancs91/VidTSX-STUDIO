// X-G1b (same bug as G1): the pack import's Open dialog is owned by the window that asked
// and restores that window first when it is minimized (a dialog owned by a minimized window
// is unusable on Windows). Shared helper: src/main/utils/open-dialog.ts, the twin of
// save-dialog.ts. The dialog is cancelled in every test: no package is read.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  fromWebContents: vi.fn(),
  showOpenDialog: vi.fn(),
  events: [] as string[],
}));

vi.mock('electron', () => ({
  app: { getVersion: () => '2.0.0', getPath: () => 'C:/ud', isPackaged: false },
  BrowserWindow: { fromWebContents: h.fromWebContents },
  dialog: { showOpenDialog: h.showOpenDialog },
}));
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined }),
  },
}));
vi.mock('../services/packages/pending-open', () => ({ takePendingPackage: vi.fn() }));
vi.mock('../services/library/library-paths', () => ({ getInstalledPacksDir: () => 'C:/ud/packs' }));
vi.mock('../services/studio/pack-package', () => ({
  inspectPackPackage: vi.fn(),
  PackageReadError: class extends Error {},
}));
vi.mock('../services/studio/pack-install', () => ({ installPackPackage: vi.fn() }));
vi.mock('../utils/paths', () => ({ getBuiltinPacksDir: () => 'C:/app/packs' }));

import type { IpcMainInvokeEvent } from 'electron';
import { handleStudioPackPackageInspect } from './studio-pack-package-handlers';

type InspectRequest = Parameters<typeof handleStudioPackPackageInspect>[1];

const SENDER = { id: 7 };
const EVENT = { sender: SENDER } as unknown as IpcMainInvokeEvent;
const NO_FILE = {} as InspectRequest;
const envPick = process.env.VIDTSX_PACK_PICK;

/** A stand-in for the BrowserWindow that owns the sender. */
function ownerWindow(state: { minimized?: boolean; destroyed?: boolean } = {}) {
  return {
    isDestroyed: () => state.destroyed === true,
    isMinimized: () => state.minimized === true,
    restore: vi.fn(() => {
      h.events.push('restore');
    }),
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  h.events.length = 0;
  h.showOpenDialog.mockImplementation(async () => {
    h.events.push('dialog');
    return { canceled: true, filePaths: [] };
  });
  delete process.env.VIDTSX_PACK_PICK;
});

afterEach(() => {
  if (envPick !== undefined) process.env.VIDTSX_PACK_PICK = envPick;
});

describe('pack import: the Open dialog and the window that asked (X-G1b)', () => {
  it("opens the dialog for the sender's window and leaves a window that is not minimized alone", async () => {
    const win = ownerWindow();
    h.fromWebContents.mockReturnValue(win);
    const result = await handleStudioPackPackageInspect(EVENT, NO_FILE);
    expect(h.fromWebContents).toHaveBeenCalledWith(SENDER);
    expect(h.showOpenDialog).toHaveBeenCalledTimes(1);
    expect(h.showOpenDialog.mock.calls[0][0]).toBe(win);
    expect(h.showOpenDialog.mock.calls[0][1]).toMatchObject({ title: 'Import transitions and filters', properties: ['openFile'] });
    expect(win.restore).not.toHaveBeenCalled();
    expect(result).toEqual({ success: false, canceled: true });
  });

  it('restores a minimized window before the dialog opens', async () => {
    const win = ownerWindow({ minimized: true });
    h.fromWebContents.mockReturnValue(win);
    await handleStudioPackPackageInspect(EVENT, NO_FILE);
    expect(h.events).toEqual(['restore', 'dialog']);
    expect(h.showOpenDialog.mock.calls[0][0]).toBe(win);
  });

  it('opens an unowned dialog when the sender has no window', async () => {
    h.fromWebContents.mockReturnValue(null);
    await handleStudioPackPackageInspect(EVENT, NO_FILE);
    expect(h.showOpenDialog.mock.calls[0]).toHaveLength(1);
    expect(h.showOpenDialog.mock.calls[0][0]).toMatchObject({ properties: ['openFile'] });
  });

  it('opens an unowned dialog, and restores nothing, when the window is gone', async () => {
    const gone = ownerWindow({ destroyed: true, minimized: true });
    h.fromWebContents.mockReturnValue(gone);
    await handleStudioPackPackageInspect(EVENT, NO_FILE);
    expect(h.showOpenDialog.mock.calls[0]).toHaveLength(1);
    expect(gone.restore).not.toHaveBeenCalled();
  });

  it('shows no dialog when a file path came with the request', async () => {
    await handleStudioPackPackageInspect(EVENT, { filePath: 'C:/x/notes.txt' } as InspectRequest);
    expect(h.showOpenDialog).not.toHaveBeenCalled();
  });
});
