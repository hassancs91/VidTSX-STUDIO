// Migration 8: a command job waiting for the user's approval (T37). The row
// keeps when the app asked, so the wait survives a restart and times out
// after 24 hours.

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'approval_asked_at', 'INTEGER');
}

export const migration008: Migration = { version: 8, name: 'command approval', up };
