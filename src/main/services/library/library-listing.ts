// Every file and folder of a library, hidden ones included, for the copy.

import fs from 'fs/promises';
import path from 'path';

/** Marks a folder made by one library copy; never copied onward. */
export const COPY_MARKER_REL = '.vidtsx/library-copy.json';

export interface ListedFile {
  /** Relative to the library, with the platform's separators normalized to `/`. */
  rel: string;
  size: number;
  mtimeMs: number;
}

export interface LibraryListing {
  files: ListedFile[];
  dirs: string[];
  bytes: number;
  /** Links to other places. They are not followed and not copied. */
  links: number;
}

function isGone(err: unknown): boolean {
  return (err as NodeJS.ErrnoException)?.code === 'ENOENT';
}

/**
 * List `root`. A folder that cannot be read fails the listing: leaving it out
 * silently would make an incomplete copy look complete. Something deleted
 * while we look is simply not there.
 */
export async function listLibrary(root: string, signal?: AbortSignal): Promise<LibraryListing> {
  const out: LibraryListing = { files: [], dirs: [], bytes: 0, links: 0 };
  const walk = async (relDir: string): Promise<void> => {
    signal?.throwIfAborted();
    let entries;
    try {
      entries = await fs.readdir(path.join(root, relDir), { withFileTypes: true });
    } catch (err) {
      if (relDir !== '' && isGone(err)) return;
      throw err;
    }
    for (const entry of entries) {
      const rel = relDir === '' ? entry.name : `${relDir}/${entry.name}`;
      if (rel === COPY_MARKER_REL) continue;
      if (entry.isDirectory()) {
        out.dirs.push(rel);
        await walk(rel);
      } else if (entry.isFile()) {
        try {
          const stat = await fs.stat(path.join(root, rel));
          out.files.push({ rel, size: stat.size, mtimeMs: stat.mtimeMs });
          out.bytes += stat.size;
        } catch (err) {
          if (!isGone(err)) throw err;
        }
      } else {
        out.links += 1;
      }
    }
  };
  await walk('');
  return out;
}
