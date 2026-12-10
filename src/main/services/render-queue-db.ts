import Database from 'better-sqlite3';
import { app } from 'electron';
import { mkdirSync } from 'fs';
import path from 'path';
import type { RenderQueueJob, RenderHistoryEntry } from '../../shared/ipc/types';
import { logEngine } from '../../logging/log-engine';
import { runMigrations } from './render-queue/migrations/run-migrations';
import { RenderJobStore } from './render-queue/job-store';

const log = logEngine.createLogger('render-queue-db');

let db: Database.Database | null = null;

export function getRenderQueueDir(): string {
  return path.join(app.getPath('userData'), 'render-queue');
}

function getDbPath(): string {
  return path.join(getRenderQueueDir(), 'render.db');
}

export function getDb(): Database.Database {
  if (db) return db;

  try {
    mkdirSync(getRenderQueueDir(), { recursive: true });
  } catch {
    // mkdir is best-effort; the Database constructor will surface a real failure.
  }

  const opened = new Database(getDbPath());
  try {
    opened.pragma('journal_mode = WAL');
    opened.pragma('foreign_keys = ON');
    opened.pragma('synchronous = NORMAL');

    // Schema lives in migration files (render-queue/migrations); a 1.5.3 file
    // carries no version and starts at migration 1, which is a no-op for it.
    runMigrations(opened);
  } catch (err) {
    // A damaged file (or a failed migration) is never kept half-open: the next
    // call tries again, so "Try again" works once the file is put right (T95).
    // The file itself is left where it is for the user to keep or remove.
    try {
      opened.close();
    } catch {
      // Already unusable; nothing more to release.
    }
    throw err;
  }

  db = opened;
  return db;
}

export function closeDb(): void {
  if (!db) return;
  try {
    db.close();
  } catch (err) {
    log.warn('Failed to close render-queue DB', {
      err: err instanceof Error ? err.message : String(err),
    });
  }
  db = null;
}

// --- Row mappers ---

function nullToUndef<T>(v: T | null): T | undefined {
  return v === null ? undefined : v;
}

interface HistoryRow {
  file_path: string;
  output_path: string;
  completed_at: number;
  file_name: string | null;
  codec: string | null;
  width: number | null;
  height: number | null;
  scale: number | null;
  file_size: number | null;
}

function rowToHistoryEntry(row: HistoryRow): RenderHistoryEntry {
  return {
    filePath: row.file_path,
    outputPath: row.output_path,
    completedAt: row.completed_at,
    fileName: nullToUndef(row.file_name),
    codec: nullToUndef(row.codec),
    width: nullToUndef(row.width),
    height: nullToUndef(row.height),
    scale: nullToUndef(row.scale),
    fileSize: nullToUndef(row.file_size),
  };
}

/** The saved queue as-is, for read-only views (Home's status strip, the
 *  bundle prune at startup). The scheduler owns every write. */
export function peekQueueJobs(): RenderQueueJob[] {
  return new RenderJobStore(getDb()).list();
}

// --- History operations ---

export function listHistoryEntries(): RenderHistoryEntry[] {
  const database = getDb();
  const rows = database
    .prepare(
      `SELECT file_path, output_path, completed_at, file_name, codec, width, height, scale, file_size
       FROM render_history
       ORDER BY completed_at DESC`
    )
    .all() as HistoryRow[];
  return rows.map(rowToHistoryEntry);
}

export function appendHistoryEntry(entry: RenderHistoryEntry): void {
  const database = getDb();
  database
    .prepare(
      `INSERT INTO render_history
         (file_path, output_path, completed_at, file_name, codec, width, height, scale, file_size)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entry.filePath,
      entry.outputPath,
      entry.completedAt,
      entry.fileName ?? null,
      entry.codec ?? null,
      entry.width ?? null,
      entry.height ?? null,
      entry.scale ?? null,
      entry.fileSize ?? null
    );
}

export function historyIsEmpty(): boolean {
  const database = getDb();
  const row = database.prepare('SELECT COUNT(*) AS n FROM render_history').get() as { n: number };
  return row.n === 0;
}

/**
 * Seed history from any "done" rows currently in the queue table.
 * Used on first SQLite run when history is still empty but the queue has finished jobs
 * (parity with the legacy seedHistoryFromQueueIfEmpty JSON behavior).
 */
export function seedHistoryFromQueue(): number {
  const database = getDb();
  const result = database
    .prepare(
      `INSERT INTO render_history
         (file_path, output_path, completed_at, file_name, codec, width, height, scale, file_size)
       SELECT file_path, output_path,
              COALESCE(completed_at, created_at) AS completed_at,
              file_name, codec, width, height, scale, file_size
       FROM render_queue
       WHERE status = 'done'
         AND file_path != ''
         AND output_path != ''`
    )
    .run();
  return result.changes;
}
