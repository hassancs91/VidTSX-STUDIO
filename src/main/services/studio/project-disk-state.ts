// Remembers what project.json looked like when this app last read or wrote
// it, so a change made by something else (an outside editor writing the
// project while it is open: content-creator gap 3) can be told apart from the
// app's own saves. The mark is the file's modification time.

import path from 'path';
import type { StudioProject } from '../../../shared/types/studio';
import { UserError } from '../../../shared/errors';

interface StatFs {
  stat(file: string): Promise<{ mtimeMs: number }>;
}

// One memory per file system: the app has one (node's), a test brings its own.
const memories = new WeakMap<StatFs, Map<string, number>>();
const keyOf = (file: string) => path.resolve(file).toLowerCase();

function memoryOf(pfs: StatFs): Map<string, number> {
  let known = memories.get(pfs);
  if (!known) {
    known = new Map();
    memories.set(pfs, known);
  }
  return known;
}

/** Call right after this app wrote the file. */
export async function rememberDiskState(pfs: StatFs, file: string): Promise<void> {
  const known = memoryOf(pfs);
  try {
    known.set(keyOf(file), (await pfs.stat(file)).mtimeMs);
  } catch {
    known.delete(keyOf(file));
  }
}

/** The file's mark now, to keep with `keepDiskMark` once its content was read
 *  and accepted; undefined when the file cannot be looked at. */
export async function readDiskMark(pfs: StatFs, file: string): Promise<number | undefined> {
  try {
    return (await pfs.stat(file)).mtimeMs;
  } catch {
    return undefined;
  }
}

export function keepDiskMark(pfs: StatFs, file: string, mark: number | undefined): void {
  if (mark === undefined) memoryOf(pfs).delete(keyOf(file));
  else memoryOf(pfs).set(keyOf(file), mark);
}

/** True when the file is not as this app left it. A file never read or
 *  written by this app, or one that cannot be looked at, counts as unchanged. */
export async function changedOutside(pfs: StatFs, file: string): Promise<boolean> {
  const mark = memoryOf(pfs).get(keyOf(file));
  if (mark === undefined) return false;
  try {
    return (await pfs.stat(file)).mtimeMs !== mark;
  } catch {
    return false;
  }
}

/** A save refused because the file on disk is newer than the editor's copy. */
export class ProjectChangedOutsideError extends UserError {
  /** Snapshot file name where the dropped editor document was kept, if it differed from disk. */
  readonly keptVersion?: string;

  constructor(keptVersion?: string) {
    super('The project was changed outside the Studio.');
    this.name = 'ProjectChangedOutsideError';
    if (keptVersion) this.keptVersion = keptVersion;
  }
}

function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((v) => canonicalJson(v === undefined ? null : v)).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

/** True when `a` and `b` carry the same project content (ignoring `updatedAt` and key order). */
export function sameProjectContent(a: StudioProject, b: unknown): boolean {
  if (!b || typeof b !== 'object' || Array.isArray(b)) return false;
  const { updatedAt: _a, ...restA } = a;
  const { updatedAt: _b, ...restB } = b as Record<string, unknown>;
  return canonicalJson(restA) === canonicalJson(restB);
}
