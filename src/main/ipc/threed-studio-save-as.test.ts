// G1: 3D › Save As must open its Save dialog for the window that asked, not for
// whichever window the OS calls focused (null → "No focused window" at once, and
// a CDP-driven or just-switched-away window is often not focused). A dialog owned
// by a MINIMIZED window is unusable on Windows (it stays off-screen and only
// returns once the owner is restored — measured with a standalone Electron 41
// repro), so the owner is restored first.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const h = vi.hoisted(() => ({
  fromWebContents: vi.fn(),
  getFocusedWindow: vi.fn(),
  showSaveDialog: vi.fn(),
  getModelPaths: vi.fn(),
}));

vi.mock('electron', () => ({
  BrowserWindow: { fromWebContents: h.fromWebContents, getFocusedWindow: h.getFocusedWindow },
  dialog: { showSaveDialog: h.showSaveDialog },
  shell: { showItemInFolder: vi.fn(), openPath: vi.fn() },
}));
vi.mock('../services/threed-studio-db', () => ({
  getModelPaths: h.getModelPaths,
  listModels: vi.fn(),
  deleteModel: vi.fn(),
}));
vi.mock('../services/threed-studio-files', () => ({ getModelsDir: () => os.tmpdir() }));
vi.mock('../services/library/library-paths', () => ({ ensureLibraryRoot: vi.fn() }));
vi.mock('../services/library/library-store', () => ({ upsertEntry: vi.fn() }));

import type { IpcMainInvokeEvent } from 'electron';
import { handleThreedStudioSaveAs } from './threed-studio-handlers';

const sender = { id: 7 };
const event = { sender } as unknown as IpcMainInvokeEvent;
const MESH = Buffer.from('glTF-fixture-bytes');
let dir: string;
let mesh: string;

function makeWindow(minimized = false) {
  return {
    isDestroyed: () => false,
    isMinimized: vi.fn(() => minimized),
    restore: vi.fn(),
  };
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'g1-save-as-'));
  mesh = path.join(dir, 'mesh.glb');
  await fs.writeFile(mesh, MESH);
  h.getModelPaths.mockImplementation((id: string) =>
    id === 'm1' ? { entry: { name: 'Teapot model' }, dir, mesh, preview: null, input: null } : null,
  );
  h.getFocusedWindow.mockReturnValue(null); // the OS says no window of ours is focused
  delete process.env.VIDTSX_SAVE_PICK;
});

afterEach(async () => {
  vi.clearAllMocks();
  delete process.env.VIDTSX_SAVE_PICK;
  await fs.rm(dir, { recursive: true, force: true });
});

describe('handleThreedStudioSaveAs (G1)', () => {
  it('opens the dialog for the sender window even when no window is focused, and copies the mesh', async () => {
    const win = makeWindow();
    h.fromWebContents.mockReturnValue(win);
    const target = path.join(dir, 'out.glb');
    h.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    const res = await handleThreedStudioSaveAs(event, { id: 'm1' });

    expect(h.fromWebContents).toHaveBeenCalledWith(sender);
    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
    expect(h.showSaveDialog).toHaveBeenCalledWith(win, {
      title: 'Save 3D model',
      defaultPath: expect.stringMatching(/^teapot.*\.glb$/),
      filters: [{ name: 'GLB 3D model', extensions: ['glb'] }],
    });
    expect(res).toEqual({ success: true, filePath: target });
    expect(await fs.readFile(target)).toEqual(MESH);
  });

  it('reports a cancel and writes nothing', async () => {
    h.fromWebContents.mockReturnValue(makeWindow());
    h.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

    const res = await handleThreedStudioSaveAs(event, { id: 'm1' });

    expect(res).toEqual({ success: false, error: 'Save cancelled' });
    expect(await fs.readdir(dir)).toEqual(['mesh.glb']);
  });

  it('restores a minimized owner before showing the dialog', async () => {
    const win = makeWindow(true);
    h.fromWebContents.mockReturnValue(win);
    h.showSaveDialog.mockImplementation(async () => {
      expect(win.restore).toHaveBeenCalled();
      return { canceled: true };
    });

    await handleThreedStudioSaveAs(event, { id: 'm1' });

    expect(win.restore).toHaveBeenCalledTimes(1);
    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
  });

  it('falls back to an unowned dialog when the sender has no window', async () => {
    h.fromWebContents.mockReturnValue(null);
    h.showSaveDialog.mockResolvedValue({ canceled: true });

    await handleThreedStudioSaveAs(event, { id: 'm1' });

    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
    expect(h.showSaveDialog.mock.calls[0]).toHaveLength(1);
    expect(h.showSaveDialog.mock.calls[0][0]).toMatchObject({ title: 'Save 3D model' });
  });

  it('VIDTSX_SAVE_PICK stands in for the dialog in automated runs', async () => {
    h.fromWebContents.mockReturnValue(makeWindow());
    const target = path.join(dir, 'picked.glb');
    process.env.VIDTSX_SAVE_PICK = target;

    const res = await handleThreedStudioSaveAs(event, { id: 'm1' });

    expect(h.showSaveDialog).not.toHaveBeenCalled();
    expect(res).toEqual({ success: true, filePath: target });
    expect(await fs.readFile(target)).toEqual(MESH);
  });

  it('answers Model not found without a dialog', async () => {
    const res = await handleThreedStudioSaveAs(event, { id: 'nope' });
    expect(res).toEqual({ success: false, error: 'Model not found' });
    expect(h.showSaveDialog).not.toHaveBeenCalled();
  });
});
