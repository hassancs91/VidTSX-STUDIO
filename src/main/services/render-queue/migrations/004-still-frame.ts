// Migration 4: light jobs (T15). A still keeps the frame it shows; its kind
// ('still') already has a column from migration 2.

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'still_frame', 'INTEGER');
}

export const migration004: Migration = { version: 4, name: 'still frame', up };
