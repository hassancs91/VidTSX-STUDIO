// What an own-command job reports when it ends (T36): the output file, its
// size and the time taken on success; the exit code and the last lines of
// its log on failure. A command that names no output file is read by looking
// for the newest video file written in its folder while it ran.

import fs from 'fs/promises';
import path from 'path';
import { isInside } from './folder-match';

export const TAIL_LINES = 50;
const MEDIA = new Set(['.mp4', '.mov', '.webm', '.mkv', '.m4v', '.avi', '.gif', '.webp']);
const SKIP_DIRS = new Set(['node_modules', '.git']);
const MAX_ENTRIES = 5000;
const MAX_DEPTH = 5;

/** "12 s", "4 min 5 s", "1 h 2 min". */
export function formatDuration(ms: number): string {
  const s = Math.max(0, Math.round(ms / 1000));
  if (s < 60) return `${s} s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ${s % 60} s`;
  return `${Math.floor(m / 60)} h ${m % 60} min`;
}

/** Keeps the last `max` lines of a stream of text chunks. */
export class LogTail {
  private lines: string[] = [];
  private partial = '';

  constructor(private readonly max = TAIL_LINES) {}

  push(chunk: string): void {
    const parts = (this.partial + chunk).split(/\r?\n|\r/);
    this.partial = parts.pop() ?? '';
    this.lines.push(...parts);
    if (this.lines.length > this.max) this.lines = this.lines.slice(-this.max);
  }

  text(): string {
    const all = this.partial ? [...this.lines, this.partial] : this.lines;
    return all.slice(-this.max).join('\n');
  }
}

/** The last percent a line of output shows ("Rendered 40%"), or null. */
export function percentIn(chunk: string): number | null {
  const all = [...chunk.matchAll(/(\d{1,3}(?:\.\d+)?)\s?%/g)];
  if (all.length === 0) return null;
  const n = Number(all[all.length - 1][1]);
  return n >= 0 && n <= 100 ? n : null;
}

/** The newest video file under `folder` changed at or after `since`, or null. */
export async function newestOutput(folder: string, since: number): Promise<{ file: string; size: number } | null> {
  let best: { file: string; size: number; mtime: number } | null = null;
  let seen = 0;
  const walk = async (dir: string, depth: number): Promise<void> => {
    let entries: import('fs').Dirent[];
    try {
      entries = await fs.readdir(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const e of entries) {
      if (++seen > MAX_ENTRIES) return;
      const full = path.join(dir, e.name);
      if (e.isDirectory()) {
        if (depth < MAX_DEPTH && !SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) await walk(full, depth + 1);
      } else if (e.isFile() && MEDIA.has(path.extname(e.name).toLowerCase())) {
        try {
          const st = await fs.stat(full);
          if (st.mtimeMs >= since - 1000 && (!best || st.mtimeMs > best.mtime)) best = { file: full, size: st.size, mtime: st.mtimeMs };
        } catch {
          // Removed while we looked.
        }
      }
    }
  };
  await walk(folder, 0);
  const found = best as { file: string; size: number; mtime: number } | null;
  return found ? { file: found.file, size: found.size } : null;
}

/** A declared output file after the run: its size, or null when it is
 *  missing, empty, or really (through a link) outside the folder. */
export async function declaredOutput(file: string, folder: string): Promise<{ file: string; size: number } | null> {
  try {
    if (!isInside(await fs.realpath(file), await fs.realpath(folder))) return null;
    const st = await fs.stat(file);
    return st.isFile() && st.size > 0 ? { file, size: st.size } : null;
  } catch {
    return null;
  }
}
