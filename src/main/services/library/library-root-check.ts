// What is at a folder the user chose for the library, and whether it can be
// used. Changes nothing, except one small file made and removed to test writing.

import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import type { LibraryFolderCheck, LibraryFolderKind } from '../../../shared/types/library-folder';
import { isFolder } from './library-dir';
import { listLibrary } from './library-listing';
import { plainCopyError } from './library-copy-errors';

/** Any one of these makes a folder a library. */
const LIBRARY_SIGNS = ['.vidtsx/index.json', 'brands', 'presets', 'packs'];
const MAX_PATH_LENGTH = 200;
const SPACE_MARGIN = 1.05;

export interface RootCheckDeps {
  freeBytes(folder: string): Promise<number>;
}

const diskDeps: RootCheckDeps = {
  async freeBytes(folder) {
    const stat = await fs.statfs(folder);
    return stat.bavail * stat.bsize;
  },
};

/** The temporary folder a copy goes to, and its journal. */
export function copyPaths(to: string): { staging: string; journal: string } {
  return { staging: `${to}.vidtsx-copy`, journal: `${to}.vidtsx-copy.journal` };
}

/** The real place of a path: links resolved as far up as the path exists. */
async function realPath(target: string): Promise<string> {
  try {
    return await fs.realpath(target);
  } catch {
    const parent = path.dirname(target);
    return parent === target ? target : path.join(await realPath(parent), path.basename(target));
  }
}

function isInside(parent: string, child: string): boolean {
  const rel = path.relative(parent, child);
  return rel !== '' && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith(`..${path.sep}`);
}

async function canWrite(folder: string): Promise<boolean> {
  const probe = path.join(folder, `.vidtsx-write-test-${randomUUID()}`);
  try {
    await fs.writeFile(probe, '', { flag: 'wx' });
    await fs.rm(probe, { force: true });
    return true;
  } catch {
    return false;
  }
}

async function kindOf(folder: string): Promise<LibraryFolderKind> {
  const entries = await fs.readdir(folder);
  if (entries.length === 0) return 'empty';
  for (const sign of LIBRARY_SIGNS) {
    if (await fs.access(path.join(folder, sign)).then(() => true, () => false)) return 'library';
  }
  return 'other';
}

/** A path the user typed, or the reason it is not one. */
export function cleanFolderPath(input: string): { path: string } | { problem: string } {
  const trimmed = input.trim().replace(/^"(.*)"$/, '$1');
  // On Windows `\\folder` counts as absolute, but names no drive.
  if (!path.isAbsolute(trimmed) || (process.platform === 'win32' && path.parse(trimmed).root.length < 3)) {
    return { problem: 'Type the full path of a folder, such as D:\\My library.' };
  }
  if (trimmed.length > MAX_PATH_LENGTH) return { problem: 'That path is too long. Choose a shorter one.' };
  const resolved = path.resolve(trimmed);
  if (process.platform === 'win32' && (/[<>"|?*\u0000-\u001f]/.test(resolved) || resolved.slice(2).includes(':'))) {
    return { problem: "That folder name has characters Windows doesn't allow." };
  }
  if (resolved === path.parse(resolved).root) return { problem: 'Choose a folder on the drive, not the drive itself.' };
  return { path: resolved };
}

export async function checkLibraryFolder(
  input: string,
  currentRoot: string,
  deps: RootCheckDeps = diskDeps,
): Promise<LibraryFolderCheck> {
  const cleaned = cleanFolderPath(input);
  if ('problem' in cleaned) return { path: input, kind: 'missing', problem: cleaned.problem };
  const [target, current] = await Promise.all([realPath(cleaned.path), realPath(currentRoot)]);
  const refuse = (problem: string, kind: LibraryFolderKind = 'missing'): LibraryFolderCheck => ({ path: target, kind, problem });

  if (path.relative(current, target) === '') return refuse('The library is already in this folder.');
  if (isInside(current, target)) return refuse('This folder is inside the current library. Choose one outside it.');
  if (isInside(target, current)) return refuse('The current library is inside this folder. Choose another one.');
  if (!isFolder(path.parse(target).root)) return refuse("That drive isn't connected.");

  const stat = await fs.stat(target).catch(() => null);
  if (!stat) return { path: target, kind: 'missing' };
  if (!stat.isDirectory()) return refuse('That is a file. Choose a folder.', 'other');
  let kind: LibraryFolderKind;
  try {
    kind = await kindOf(target);
  } catch {
    return refuse("The Studio can't read this folder. Choose another one.", 'other');
  }
  if (!(await canWrite(target))) return refuse("The Studio can't save files in this folder. Choose another one.", kind);
  if (kind !== 'empty' || !isFolder(current)) return { path: target, kind };
  return { path: target, kind, copy: await estimateCopy(current, target, deps) };
}

async function estimateCopy(from: string, to: string, deps: RootCheckDeps): Promise<LibraryFolderCheck['copy']> {
  let found;
  try {
    found = await listLibrary(from);
  } catch (err) {
    return { files: 0, bytes: 0, links: 0, problem: plainCopyError(err) };
  }
  const size = { files: found.files.length, bytes: found.bytes, links: found.links };
  const parent = path.dirname(to);
  if (!(await canWrite(parent))) {
    return { ...size, problem: `The Studio can't save files in ${parent}, where the copy is prepared. Choose another folder.` };
  }
  try {
    if ((await deps.freeBytes(parent)) < found.bytes * SPACE_MARGIN) {
      return { ...size, problem: "There isn't enough free space on that drive for the library." };
    }
  } catch (err) {
    return { ...size, problem: plainCopyError(err) };
  }
  return size;
}

/** Make a folder the user asked for. The only place a chosen folder is created. */
export async function createLibraryFolder(input: string): Promise<string> {
  const cleaned = cleanFolderPath(input);
  if ('problem' in cleaned) throw new Error(cleaned.problem);
  try {
    await fs.mkdir(cleaned.path, { recursive: true });
  } catch (err) {
    throw new Error("The folder couldn't be created. Check the path, or choose another place.", { cause: err });
  }
  return cleaned.path;
}
