// Migration 5: work an in-app feature runs in a queue slot (T22/T23). The row
// says it is attached (no Retry, fails after a restart) and what inside its
// source it belongs to (a flow run's id).

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'attached', 'INTEGER');
  addColumnIfMissing(db, 'render_queue', 'source_ref', 'TEXT');
}

export const migration005: Migration = { version: 5, name: 'attached work', up };
