// Migration 3: where a job came from (release-1.6 PLAN step 2, T17).
//
// The old single 'app' source splits into the screen that sent the job:
// Studio (its exports always carry an export engine) or TSX Creator. Outside
// callers get a column for the name they give themselves. A start-order index
// serves "which waiting job runs next".

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'caller_name', 'TEXT');
  db.prepare(
    "UPDATE render_queue SET source = CASE WHEN export_engine IS NOT NULL THEN 'studio' ELSE 'tsx-creator' END WHERE source = 'app'",
  ).run();
  db.exec('CREATE INDEX IF NOT EXISTS idx_render_queue_start ON render_queue(status, priority DESC, position ASC)');
}

export const migration003: Migration = { version: 3, name: 'job source', up };
