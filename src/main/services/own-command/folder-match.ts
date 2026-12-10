// Is a caller's folder one the user allowed for own-command jobs (T36)?
// Allowed: a listed folder or a folder below it. Refused: any `..` step (a
// path may not climb, even back inside), a UNC or device path, a folder that
// is missing, and a folder whose real place (junctions and links followed)
// is outside every listed folder. Compared without case on Windows, and a
// trailing slash makes no difference.

import fs from 'fs/promises';
import path from 'path';
import { isLocalDrivePath } from '../door/local-path';

export type FolderCheck = { ok: true; folder: string } | { ok: false; error: string };

export interface FolderFs {
  realpath(p: string): Promise<string>;
  isDirectory(p: string): Promise<boolean>;
}

export const realFolderFs: FolderFs = {
  realpath: (p) => fs.realpath(p),
  isDirectory: async (p) => (await fs.stat(p)).isDirectory(),
};

export const NOT_ALLOWED = 'This folder is not on the list of folders allowed to run commands (Settings > Outside access).';

/** `child` is `parent` or inside it (both already absolute and normalised). */
export function isInside(child: string, parent: string, platform: NodeJS.Platform = process.platform): boolean {
  const p = platform === 'win32' ? path.win32 : path.posix;
  const fold = (s: string) => (platform === 'win32' ? s.toLowerCase() : s);
  const rel = p.relative(fold(p.resolve(parent)), fold(p.resolve(child)));
  return rel === '' || (!rel.startsWith('..') && !p.isAbsolute(rel));
}

export function climbs(given: string): boolean {
  return given.split(/[\\/]+/).some((part) => part === '..');
}

export async function checkCommandFolder(
  given: unknown,
  allowed: readonly string[],
  fsx: FolderFs = realFolderFs,
  platform: NodeJS.Platform = process.platform,
): Promise<FolderCheck> {
  if (typeof given !== 'string' || given.trim() === '') return { ok: false, error: '"folder" must be the full path of a folder.' };
  if (given.length > 1024) return { ok: false, error: '"folder" is longer than 1024 characters.' };
  if (!isLocalDrivePath(given, platform)) return { ok: false, error: '"folder" must be a full path on a drive of this computer.' };
  if (climbs(given)) return { ok: false, error: NOT_ALLOWED };
  let real: string;
  try {
    real = await fsx.realpath(given);
    if (!(await fsx.isDirectory(real))) return { ok: false, error: '"folder" is not a folder.' };
  } catch {
    return { ok: false, error: 'There is no folder at "folder".' };
  }
  for (const listed of allowed) {
    let listedReal: string;
    try {
      listedReal = await fsx.realpath(listed);
    } catch {
      continue; // A listed folder that is gone allows nothing.
    }
    if (isInside(real, listedReal, platform)) return { ok: true, folder: real };
  }
  return { ok: false, error: NOT_ALLOWED };
}
