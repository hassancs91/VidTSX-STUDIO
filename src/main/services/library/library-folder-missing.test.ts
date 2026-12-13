// The chosen folder is gone (an unplugged drive): nothing may make it again.
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const env = vi.hoisted(() => ({ settings: new Map<string, unknown>(), userData: '' }));
vi.mock('electron', () => ({ app: { getPath: () => env.userData, isPackaged: false, getAppPath: () => process.cwd() } }));
vi.mock('../settings-db', () => ({
  getValue: (key: string) => env.settings.get(key),
  setValue: (key: string, value: unknown) => { env.settings.set(key, value); },
}));

const paths = await import('./library-paths');
const { LibraryFolderMissingError, makeLibraryDir } = await import('./library-dir');
const { createBrand } = await import('./brand-store');
const { createPreset } = await import('./preset-store');
const { writeIndex } = await import('./library-index-io');

let tmp: string;
let usb: string;
const exists = (p: string) => fs.stat(p).then(() => true, () => false);

beforeAll(async () => { tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-missing-')); });
afterAll(() => fs.rm(tmp, { recursive: true, force: true }));
beforeEach(async () => {
  env.settings.clear();
  env.userData = path.join(tmp, `profile-${Math.random()}`);
  usb = path.join(tmp, `usb-${Math.random()}`);
});

describe('getLibraryRoot', () => {
  it('makes the default folder when it is needed', async () => {
    const root = paths.getLibraryRoot();
    expect(root).toBe(paths.getDefaultLibraryRoot());
    expect(await exists(root)).toBe(true);
  });

  it('returns the chosen folder when it is there', async () => {
    await fs.mkdir(usb);
    paths.setLibraryRootOverride(usb);
    expect(paths.getLibraryRoot()).toBe(usb);
  });

  it('refuses a missing chosen folder, tells the screens, and makes neither folder', async () => {
    paths.setLibraryRootOverride(usb);
    const told = vi.fn();
    const off = paths.onLibraryFolderMissing(told);
    expect(() => paths.getLibraryRoot()).toThrow(LibraryFolderMissingError);
    off();
    expect(told).toHaveBeenCalledWith(usb);
    expect(paths.getInstalledPacksDir()).toBe(path.join(usb, 'packs'));
    expect(await exists(usb)).toBe(false);
    expect(await exists(paths.getDefaultLibraryRoot())).toBe(false);
  });
});

describe('writers given a folder that went missing', () => {
  const writers: Array<[string, () => Promise<unknown>]> = [
    ['a folder', () => makeLibraryDir(usb, path.join(usb, 'music'))],
    ['a brand', () => createBrand(usb, {
      name: 'Acme',
      palette: { primary: '#111111', secondary: '#222222', background: '#333333', text: '#ffffff', accent: '#ff0000' },
      fonts: { display: 'Inter', body: 'Inter' },
    } as never)],
    ['a preset', () => createPreset(usb, { name: 'Promo', videoKind: 'long', workflow: [], body: '# P' } as never)],
    ['the index', () => writeIndex(usb, {} as never)],
  ];
  it.each(writers)('refuse %s and create nothing', async (_name, write) => {
    await expect(write()).rejects.toThrow(LibraryFolderMissingError);
    expect(await exists(usb)).toBe(false);
  });
});
