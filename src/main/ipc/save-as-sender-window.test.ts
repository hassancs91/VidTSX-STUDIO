// X-G1a (same bug as G1): Image Studio, Video Studio and screenshot Save As
// must open their Save dialog for the window that asked, not for whichever
// window the OS calls focused (null → "No focused window" at once), and must
// restore a minimized owner first (a dialog owned by a minimized window is
// unusable on Windows). Shared helper: src/main/utils/save-dialog.ts.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const h = vi.hoisted(() => ({
  fromWebContents: vi.fn(),
  getFocusedWindow: vi.fn(),
  showSaveDialog: vi.fn(),
  listImages: vi.fn(),
  getVideoFilePath: vi.fn(),
}));

vi.mock('electron', () => ({
  BrowserWindow: { fromWebContents: h.fromWebContents, getFocusedWindow: h.getFocusedWindow },
  dialog: { showSaveDialog: h.showSaveDialog },
  clipboard: { writeImage: vi.fn() },
  nativeImage: {
    createFromDataURL: () => ({ isEmpty: () => false, toPNG: () => Buffer.from('png-bytes'), toJPEG: () => Buffer.from('jpg') }),
  },
}));
vi.mock('../services/image-studio-db', () => ({
  listImages: h.listImages,
  saveImage: vi.fn(),
  deleteImage: vi.fn(),
  getImageBuffer: vi.fn(),
}));
vi.mock('../services/image-studio-validation', () => ({ validateSaveImageInput: vi.fn() }));
vi.mock('../services/video-studio-db', () => ({
  getVideoFilePath: h.getVideoFilePath,
  listVideos: vi.fn(),
  deleteVideo: vi.fn(),
}));
vi.mock('../services/video-studio-save', () => ({
  saveVideoFromUrl: vi.fn(),
  findVideoEntryByFileUrl: vi.fn(),
  fileVideoInFolder: vi.fn(),
}));
vi.mock('../../shared/content-safety', () => ({ ModerationBlockedError: class extends Error {} }));

import type { IpcMainInvokeEvent } from 'electron';
import { handleImageStudioSaveAs } from './image-studio-handlers';
import { handleVideoStudioSaveAs } from './video-studio-handlers';
import { handleScreenshotSave } from './screenshot-handlers';

const sender = { id: 9 };
const event = { sender } as unknown as IpcMainInvokeEvent;
const BYTES = Buffer.from('media-fixture-bytes');
let dir: string;

function makeWindow(minimized = false) {
  return { isDestroyed: () => false, isMinimized: vi.fn(() => minimized), restore: vi.fn() };
}

interface Case {
  name: string;
  run: () => Promise<{ success: boolean; filePath?: string; error?: string }>;
  title: string;
  defaultPath: string;
  ext: string;
  /** Bytes written to the chosen path. */
  expected: () => Buffer;
}

const cases: Case[] = [
  {
    name: 'Image Studio',
    run: () => handleImageStudioSaveAs(event, { id: 'i1' }),
    title: 'Save Image',
    defaultPath: 'cat.png',
    ext: 'png',
    expected: () => BYTES,
  },
  {
    name: 'Video Studio',
    run: () => handleVideoStudioSaveAs(event, { id: 'v1' }),
    title: 'Save Video',
    defaultPath: 'clip.mp4',
    ext: 'mp4',
    expected: () => BYTES,
  },
  {
    name: 'Screenshot',
    run: () => handleScreenshotSave(event, { dataUrl: 'data:image/png;base64,AAAA', fileName: 'shot.png' }),
    title: 'Save Screenshot',
    defaultPath: 'shot.png',
    ext: 'png',
    expected: () => Buffer.from('png-bytes'),
  },
];

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'xg1a-save-as-'));
  await fs.writeFile(path.join(dir, 'cat.png'), BYTES);
  await fs.writeFile(path.join(dir, 'clip.mp4'), BYTES);
  h.listImages.mockResolvedValue({ entries: [{ id: 'i1', fileName: 'cat.png' }], folders: [], basePath: dir });
  h.getVideoFilePath.mockImplementation(async (id: string) => (id === 'v1' ? path.join(dir, 'clip.mp4') : null));
  h.getFocusedWindow.mockReturnValue(null); // the OS says no window of ours is focused
  delete process.env.VIDTSX_SAVE_PICK;
});

afterEach(async () => {
  vi.clearAllMocks();
  delete process.env.VIDTSX_SAVE_PICK;
  await fs.rm(dir, { recursive: true, force: true });
});

describe.each(cases)('$name Save As (X-G1a)', (c) => {
  it('opens the dialog for the sender window even when no window is focused, and writes the file', async () => {
    const win = makeWindow();
    h.fromWebContents.mockReturnValue(win);
    const target = path.join(dir, `out.${c.ext}`);
    h.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    const res = await c.run();

    expect(h.fromWebContents).toHaveBeenCalledWith(sender);
    expect(h.getFocusedWindow).not.toHaveBeenCalled();
    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
    expect(h.showSaveDialog).toHaveBeenCalledWith(
      win,
      expect.objectContaining({ title: c.title, defaultPath: c.defaultPath }),
    );
    expect(res).toEqual({ success: true, filePath: target });
    expect(await fs.readFile(target)).toEqual(c.expected());
  });

  it('restores a minimized owner before the dialog', async () => {
    const win = makeWindow(true);
    h.fromWebContents.mockReturnValue(win);
    h.showSaveDialog.mockImplementation(async () => {
      expect(win.restore).toHaveBeenCalledTimes(1);
      return { canceled: true, filePath: '' };
    });

    await c.run();

    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
  });

  it('shows an unowned dialog when the sender has no window', async () => {
    h.fromWebContents.mockReturnValue(null);
    const target = path.join(dir, `unowned.${c.ext}`);
    h.showSaveDialog.mockResolvedValue({ canceled: false, filePath: target });

    const res = await c.run();

    expect(h.showSaveDialog).toHaveBeenCalledTimes(1);
    expect(h.showSaveDialog.mock.calls[0]).toHaveLength(1);
    expect(h.showSaveDialog.mock.calls[0][0]).toMatchObject({ title: c.title });
    expect(res).toEqual({ success: true, filePath: target });
  });

  it('reports a cancel and writes nothing', async () => {
    h.fromWebContents.mockReturnValue(makeWindow());
    h.showSaveDialog.mockResolvedValue({ canceled: true, filePath: '' });

    const res = await c.run();

    expect(res).toEqual({ success: false, error: 'Save cancelled' });
    expect((await fs.readdir(dir)).sort()).toEqual(['cat.png', 'clip.mp4']);
  });

  it('VIDTSX_SAVE_PICK answers in place of the dialog', async () => {
    const target = path.join(dir, `picked.${c.ext}`);
    process.env.VIDTSX_SAVE_PICK = target;

    const res = await c.run();

    expect(h.showSaveDialog).not.toHaveBeenCalled();
    expect(res).toEqual({ success: true, filePath: target });
    expect(await fs.readFile(target)).toEqual(c.expected());
  });
});
