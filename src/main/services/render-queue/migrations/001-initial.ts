// Migration 1: the render queue's tables as 1.5.3 left them.
//
// Every statement is "if not exists" / "add only if missing", because a 1.5.3
// database already has these tables (built by the old getDb) but records no
// schema version. Running this on it changes nothing; on a fresh file it builds
// the 1.5.3 schema, so both start migration 2 from the same place.

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS render_queue (
      id TEXT PRIMARY KEY,
      file_name TEXT NOT NULL,
      file_path TEXT NOT NULL,
      bundle_url TEXT,
      composition_id TEXT NOT NULL,
      output_path TEXT NOT NULL,
      codec TEXT NOT NULL,
      width INTEGER NOT NULL,
      height INTEGER NOT NULL,
      fps INTEGER NOT NULL,
      crf INTEGER,
      muted INTEGER,
      scale REAL,
      every_nth_frame INTEGER,
      number_of_gif_loops INTEGER,
      input_props TEXT,
      transparent INTEGER,
      cpu_usage TEXT,
      status TEXT NOT NULL,
      progress REAL NOT NULL,
      frames_rendered INTEGER NOT NULL,
      total_frames INTEGER NOT NULL,
      file_size INTEGER,
      error TEXT,
      created_at INTEGER NOT NULL,
      completed_at INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_render_queue_created_at ON render_queue(created_at ASC);

    CREATE TABLE IF NOT EXISTS render_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      file_path TEXT NOT NULL,
      output_path TEXT NOT NULL,
      completed_at INTEGER NOT NULL,
      file_name TEXT,
      codec TEXT,
      width INTEGER,
      height INTEGER,
      scale REAL,
      file_size INTEGER
    );
    CREATE INDEX IF NOT EXISTS idx_render_history_completed_at ON render_history(completed_at DESC);
  `);
  addColumnIfMissing(db, 'render_queue', 'export_engine', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'export_source', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'started_at', 'INTEGER');
}

export const migration001: Migration = { version: 1, name: 'initial (1.5.3 schema)', up };
