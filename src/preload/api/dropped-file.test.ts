import { readFileSync } from 'fs';
import { join } from 'path';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The dropped-file preload surface (B-inv-8): ONE function, no IPC channel.
// `File.path` is gone since Electron 32; `webUtils.getPathForFile` replaces it
// and has to be called in the preload, on the File the page hands over.
const PACK_PATH = 'C:\\Users\\someone\\Downloads\\volume-01.vidtsxpack';
const webUtils = vi.hoisted(() => ({ getPathForFile: vi.fn((_file: unknown): unknown => '') }));
vi.mock('electron', () => ({ webUtils }));

const { droppedFileApi } = await import('./dropped-file');

const ROOT = join(__dirname, '..', '..', '..');
const read = (rel: string): string => readFileSync(join(ROOT, rel), 'utf8');
const dropped = (name: string): File => ({ name }) as unknown as File;

beforeEach(() => {
  webUtils.getPathForFile.mockReset();
  webUtils.getPathForFile.mockReturnValue(PACK_PATH);
});

describe('the dropped-file preload surface', () => {
  it('exposes exactly one function', () => {
    expect(Object.keys(droppedFileApi)).toEqual(['pathForDroppedFile']);
  });

  it('hands the File to webUtils and returns its absolute path', () => {
    const file = dropped('volume-01.vidtsxpack');
    expect(droppedFileApi.pathForDroppedFile(file)).toBe(PACK_PATH);
    expect(webUtils.getPathForFile).toHaveBeenCalledTimes(1);
    expect(webUtils.getPathForFile).toHaveBeenCalledWith(file);
  });

  it('a File with no file on disk gives an empty path', () => {
    webUtils.getPathForFile.mockReturnValue('');
    expect(droppedFileApi.pathForDroppedFile(dropped('made-in-script.vidtsxpack'))).toBe('');
  });

  it('something that is not a File gives an empty path instead of throwing', () => {
    webUtils.getPathForFile.mockImplementation(() => {
      throw new TypeError('not a File');
    });
    expect(droppedFileApi.pathForDroppedFile('nope' as unknown as File)).toBe('');
    webUtils.getPathForFile.mockReturnValue(undefined);
    expect(droppedFileApi.pathForDroppedFile(dropped('odd.vidtsxpack'))).toBe('');
  });

  it('needs no IPC: the module never touches ipcRenderer', () => {
    expect(read('src/preload/api/dropped-file.ts')).not.toMatch(/ipcRenderer/);
  });

  it('is registered on the bridge and declared for the page', () => {
    const preload = read('src/preload/preload.ts');
    expect(preload).toMatch(/import \{ droppedFileApi \} from '\.\/api\/dropped-file';/);
    expect(preload).toMatch(/\.\.\.droppedFileApi,/);
    expect(read('src/renderer/types/electron.d.ts')).toMatch(/pathForDroppedFile: \(file: File\) => string;/);
  });
});
