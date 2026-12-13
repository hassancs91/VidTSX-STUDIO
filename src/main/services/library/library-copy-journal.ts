// The record of files a library copy has verified: one JSON line each, beside
// the copy, so a stopped copy continues without reading them all again.

import fs from 'fs/promises';

export interface JournalEntry {
  rel: string;
  /** The original's size and date when it was verified. */
  size: number;
  mtimeMs: number;
  /** The copy's date (equal to the original's, except on drives with coarse dates). */
  copyMtimeMs: number;
  sha256: string;
}

function isEntry(value: unknown): value is JournalEntry {
  const e = value as Partial<JournalEntry> | null;
  return typeof e === 'object' && e !== null && typeof e.rel === 'string' && typeof e.size === 'number'
    && typeof e.mtimeMs === 'number' && typeof e.copyMtimeMs === 'number' && typeof e.sha256 === 'string';
}

/** A missing file is an empty journal; a line cut off by a crash is ignored. */
export async function readJournal(file: string): Promise<Map<string, JournalEntry>> {
  const entries = new Map<string, JournalEntry>();
  let raw: string;
  try {
    raw = await fs.readFile(file, 'utf-8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return entries;
    throw err;
  }
  for (const line of raw.split('\n')) {
    if (line.trim() === '') continue;
    try {
      const entry: unknown = JSON.parse(line);
      if (isEntry(entry)) entries.set(entry.rel, entry);
    } catch {
      // Cut off mid-write: that file is copied again.
    }
  }
  return entries;
}

/** Starts on a new line, so it never lands on one a crash cut off. */
export async function appendJournal(file: string, entry: JournalEntry): Promise<void> {
  await fs.appendFile(file, `\n${JSON.stringify(entry)}`, 'utf-8');
}
