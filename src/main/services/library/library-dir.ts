// The one rule about a library folder that is gone: it is never made again by
// accident. Every writer inside the library creates its folders through here.

import fs from 'fs/promises';
import { statSync } from 'fs';

import { UserError } from '../../../shared/errors';

export class LibraryFolderMissingError extends UserError {
  readonly root: string;
  constructor(root: string) {
    super("Your library folder can't be found. Connect its drive, or choose another folder in Settings.");
    this.name = 'LibraryFolderMissingError';
    this.root = root;
  }
}

export function isFolder(target: string): boolean {
  try {
    return statSync(target).isDirectory();
  } catch {
    return false;
  }
}

/** Throws when the library folder itself is not there. */
export function assertLibraryFolder(root: string): void {
  if (!isFolder(root)) throw new LibraryFolderMissingError(root);
}

/** `mkdir -p` inside the library. Refuses when the library folder is missing. */
export async function makeLibraryDir(root: string, dir: string): Promise<void> {
  assertLibraryFolder(root);
  await fs.mkdir(dir, { recursive: true });
}
