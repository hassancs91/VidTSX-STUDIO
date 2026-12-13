import path from 'path';
import { mkdirSync } from 'fs';
import { getAssetsDir } from '../../utils/paths';
import { getValue, setValue } from '../settings-db';
import { isFolder, LibraryFolderMissingError } from './library-dir';

/**
 * Assets-root resolution for the library (ASSET_LIBRARY_DESIGN.md L1,
 * LIBRARY_FOLDER_DESIGN.md). Default is the app's existing
 * `userData/assets`; the "Library folder" setting lets big media libraries
 * live off C:. The index travels inside the folder (`.vidtsx/`).
 *
 * The default folder is created when needed. A folder the user chose never
 * is: when it can't be found (an unplugged drive), everything here that needs
 * it throws `LibraryFolderMissingError` instead.
 */

const ASSETS_ROOT_OVERRIDE_KEY = 'assetsRootOverride';

/** Dot-folder inside the assets root holding the index overlay. */
export const LIBRARY_META_DIR = '.vidtsx';

export function getDefaultLibraryRoot(): string {
  return getAssetsDir();
}

/** The folder in the settings, there or not. Use `getLibraryRoot` to work in it. */
export function getConfiguredLibraryRoot(): string {
  return getLibraryRootOverride() ?? getDefaultLibraryRoot();
}

type MissingListener = (root: string) => void;
const missingListeners = new Set<MissingListener>();

/** Told each time something needed the chosen library folder and it was not there. */
export function onLibraryFolderMissing(listener: MissingListener): () => void {
  missingListeners.add(listener);
  return () => {
    missingListeners.delete(listener);
  };
}

/** The library folder, ready to use: it exists, or this throws. */
export function getLibraryRoot(): string {
  const root = getConfiguredLibraryRoot();
  if (isFolder(root)) return root;
  if (getLibraryRootOverride() === undefined) {
    try {
      mkdirSync(root, { recursive: true });
    } catch {
      // The caller's own read or write reports it, with its file.
    }
    return root;
  }
  for (const listener of [...missingListeners]) listener(root);
  throw new LibraryFolderMissingError(root);
}

/** Where installed packs live inside the assets root — beside brands/, so they
 *  travel with the library and follow the root override. Caption packs and
 *  transition packs share it (PACKS_DESIGN.md, TRANSITION_PACKS_DESIGN.md).
 *  Never throws: with the library folder missing, the scans find no installed
 *  pack and the built-in ones still work. Whoever installs a pack calls
 *  `getLibraryRoot()` first. */
export function getInstalledPacksDir(): string {
  return path.join(getConfiguredLibraryRoot(), 'packs');
}

export function getLibraryRootOverride(): string | undefined {
  const override = getValue<string>(ASSETS_ROOT_OVERRIDE_KEY);
  return typeof override === 'string' && override.trim() !== '' ? override : undefined;
}

/** Set (absolute path) or clear (null) the assets-root override. Only the
 *  switch at startup calls this (library-switch-finish.ts). */
export function setLibraryRootOverride(root: string | null): void {
  setValue(ASSETS_ROOT_OVERRIDE_KEY, root === null ? undefined : root);
}

export async function ensureLibraryRoot(): Promise<string> {
  return getLibraryRoot();
}

export function getLibraryIndexPath(root: string): string {
  return path.join(root, LIBRARY_META_DIR, 'index.json');
}

/** POSIX-separator rel path for index keys, regardless of platform. */
export function toLibraryRelPath(root: string, absPath: string): string {
  return path.relative(root, absPath).split(path.sep).join('/');
}

/**
 * The index key of an absolute path that lies UNDER `root`, else null — the
 * root itself, a parent, another drive, and a sibling folder that merely shares
 * the root as a string prefix (`<root>-other\x.mp3`) are all outside. Case-
 * insensitive on Windows (path.relative is), separators normalized to POSIX.
 */
export function libraryRelPathOf(root: string, absPath: string): string | null {
  const rel = path.relative(path.resolve(root), path.resolve(absPath));
  if (rel === '' || path.isAbsolute(rel) || rel === '..' || rel.startsWith(`..${path.sep}`)) {
    return null;
  }
  return rel.split(path.sep).join('/');
}

/** Resolve a library-relative path, refusing anything that escapes the root. */
export function resolveLibraryPath(root: string, relPath: string): string {
  const resolved = path.resolve(root, relPath);
  if (resolved !== root && !resolved.startsWith(root + path.sep)) {
    throw new Error('Path escapes the assets root');
  }
  return resolved;
}
