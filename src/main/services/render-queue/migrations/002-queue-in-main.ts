// Migration 2: the queue moves into the main process (release-1.6 PLAN step 1).
//
// Adds what a job needs to be started again by main after a restart: the GPU
// backend, hardware acceleration, the verify engine, and the engine's result
// (encoder, report path, message). Plus the fields later steps order and
// recover by: source, priority, kind, position and restarts.
//
// Existing rows keep their ids and get a position in their old (created) order.

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'gpu_backend', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'hardware_acceleration', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'verify_against_engine', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'encoder_name', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'encoder_hw', 'INTEGER');
  addColumnIfMissing(db, 'render_queue', 'report_path', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'message', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'source', "TEXT NOT NULL DEFAULT 'app'");
  addColumnIfMissing(db, 'render_queue', 'priority', 'INTEGER NOT NULL DEFAULT 1');
  addColumnIfMissing(db, 'render_queue', 'kind', "TEXT NOT NULL DEFAULT 'render'");
  addColumnIfMissing(db, 'render_queue', 'position', 'INTEGER NOT NULL DEFAULT 0');
  addColumnIfMissing(db, 'render_queue', 'restarts', 'INTEGER NOT NULL DEFAULT 0');

  const rows = db.prepare('SELECT id FROM render_queue ORDER BY created_at ASC').all() as Array<{ id: string }>;
  const setPosition = db.prepare('UPDATE render_queue SET position = ? WHERE id = ?');
  rows.forEach((row, index) => setPosition.run(index + 1, row.id));
  db.exec('CREATE INDEX IF NOT EXISTS idx_render_queue_position ON render_queue(position ASC)');
}

export const migration002: Migration = { version: 2, name: 'queue in main', up };
