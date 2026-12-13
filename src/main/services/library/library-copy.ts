// Copies a library into a temporary folder and verifies every file. Reads the
// original only. Windows' own file copy is used because it keeps the exact
// modified date, which the library index compares (LIBRARY_FOLDER_DESIGN.md 4).

import { createHash } from 'crypto';
import { createReadStream } from 'fs';
import fs from 'fs/promises';
import path from 'path';
import { pipeline } from 'stream/promises';
import { appendJournal, readJournal, type JournalEntry } from './library-copy-journal';
import { LibraryCopyError } from './library-copy-errors';
import { COPY_MARKER_REL, listLibrary, type LibraryListing, type ListedFile } from './library-listing';

/** Drives formatted as exFAT or FAT keep dates to two seconds. */
const DATE_SLACK_MS = 2_000;

export interface CopyProgress {
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
}

export interface CopyLibraryOptions {
  from: string;
  /** The temporary folder. Made here, or continued when it carries `id`. */
  staging: string;
  journal: string;
  id: string;
  /** True at the next start, when nothing else runs: every difference must be settled. */
  settle: boolean;
  signal?: AbortSignal;
  onProgress?: (progress: CopyProgress) => void;
  /** Tests only: stands in for the file copy. */
  copyFile?: (from: string, to: string) => Promise<void>;
}

export interface CopyLibraryResult extends CopyProgress {
  links: number;
  /** Files that changed while they were copied; the settling pass takes them. */
  unsettled: string[];
}

export async function readCopyMarker(folder: string): Promise<string | null> {
  try {
    const raw = JSON.parse(await fs.readFile(path.join(folder, COPY_MARKER_REL), 'utf-8')) as { id?: unknown };
    return typeof raw.id === 'string' ? raw.id : null;
  } catch {
    return null;
  }
}

async function openStaging(staging: string, id: string): Promise<void> {
  try {
    await fs.mkdir(staging);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'EEXIST') throw err;
    if ((await readCopyMarker(staging)) === id) return;
    // Ours from a stop between mkdir and the marker, when it holds nothing.
    if ((await fs.readdir(staging)).length > 0) {
      throw new LibraryCopyError(`A folder named ${path.basename(staging)} is already there. Move it away, then try again.`);
    }
  }
  const marker = path.join(staging, COPY_MARKER_REL);
  await fs.mkdir(path.dirname(marker), { recursive: true });
  await fs.writeFile(marker, JSON.stringify({ id }), 'utf-8');
}

async function sha256(file: string, signal?: AbortSignal): Promise<string> {
  const hash = createHash('sha256');
  await pipeline(createReadStream(file, { highWaterMark: 1 << 20 }), hash, { signal });
  return hash.digest('hex');
}

async function removeStaged(target: string): Promise<void> {
  // A read-only original makes a read-only copy, which Windows won't delete.
  await fs.chmod(target, 0o666).catch(() => undefined);
  await fs.rm(target, { force: true });
}

/** The journal entry when the copy is right; null when the original changed meanwhile or is gone. */
async function copyVerified(opts: CopyLibraryOptions, rel: string): Promise<JournalEntry | null> {
  const from = path.join(opts.from, rel);
  const to = path.join(opts.staging, rel);
  const copy = opts.copyFile ?? ((a: string, b: string) => fs.copyFile(a, b));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    opts.signal?.throwIfAborted();
    await removeStaged(to);
    try {
      const before = await fs.stat(from);
      await copy(from, to);
      const [want, got] = await Promise.all([sha256(from, opts.signal), sha256(to, opts.signal)]);
      const [after, staged] = await Promise.all([fs.stat(from), fs.stat(to)]);
      if (before.size !== after.size || before.mtimeMs !== after.mtimeMs) return null;
      if (want === got && staged.size === after.size && Math.abs(staged.mtimeMs - after.mtimeMs) <= DATE_SLACK_MS) {
        return { rel, size: after.size, mtimeMs: after.mtimeMs, copyMtimeMs: staged.mtimeMs, sha256: want };
      }
    } catch (err) {
      const gone = (err as NodeJS.ErrnoException).code === 'ENOENT'
        && await fs.stat(from).then(() => false, () => true)
        && await fs.stat(opts.from).then(() => true, () => false);
      if (!gone) throw err;
      await removeStaged(to);
      return null;
    }
  }
  throw new LibraryCopyError(`${rel} didn't match its original after two tries. Check the drive, then continue.`);
}

async function isDone(opts: CopyLibraryOptions, file: ListedFile, entry: JournalEntry | undefined): Promise<boolean> {
  if (!entry || entry.size !== file.size || entry.mtimeMs !== file.mtimeMs) return false;
  try {
    const staged = await fs.stat(path.join(opts.staging, file.rel));
    return staged.size === entry.size && staged.mtimeMs === entry.copyMtimeMs;
  } catch {
    return false;
  }
}

/** Drop from the copy what is no longer in the original. */
async function removeExtras(staging: string, want: LibraryListing): Promise<void> {
  const have = await listLibrary(staging);
  const files = new Set(want.files.map((f) => f.rel));
  const dirs = new Set([...want.dirs, path.posix.dirname(COPY_MARKER_REL)]);
  for (const file of have.files) {
    if (!files.has(file.rel)) await removeStaged(path.join(staging, file.rel));
  }
  // Deepest first; rmdir refuses a folder that still holds something.
  for (const dir of have.dirs.filter((d) => !dirs.has(d)).reverse()) await fs.rmdir(path.join(staging, dir));
}

/** Copy, or continue, or settle. Throws on anything that leaves the copy incomplete. */
export async function copyLibrary(opts: CopyLibraryOptions): Promise<CopyLibraryResult> {
  const listing = await listLibrary(opts.from, opts.signal);
  await openStaging(opts.staging, opts.id);
  const journal = await readJournal(opts.journal);
  if (opts.settle) await removeExtras(opts.staging, listing);
  for (const dir of listing.dirs) await fs.mkdir(path.join(opts.staging, dir), { recursive: true });

  const progress: CopyProgress = {
    filesDone: 0, filesTotal: listing.files.length, bytesDone: 0, bytesTotal: listing.bytes,
  };
  const unsettled: string[] = [];
  opts.onProgress?.({ ...progress });
  for (const file of listing.files) {
    opts.signal?.throwIfAborted();
    if (!(await isDone(opts, file, journal.get(file.rel)))) {
      await fs.mkdir(path.dirname(path.join(opts.staging, file.rel)), { recursive: true });
      const entry = await copyVerified(opts, file.rel);
      if (entry) await appendJournal(opts.journal, entry);
      else unsettled.push(file.rel);
    }
    progress.filesDone += 1;
    progress.bytesDone += file.size;
    opts.onProgress?.({ ...progress });
  }
  if (opts.settle && unsettled.length > 0) {
    throw new LibraryCopyError('The old library is still changing. Close other apps that use it, then continue.');
  }
  return { ...progress, links: listing.links, unsettled };
}
