// Migration 7: own-command jobs (T36). The row keeps the command it runs
// (folder, program, arguments as JSON) and where its full log is kept.

import type Database from 'better-sqlite3';
import { addColumnIfMissing } from './add-column';
import type { Migration } from './types';

function up(db: Database.Database): void {
  addColumnIfMissing(db, 'render_queue', 'command', 'TEXT');
  addColumnIfMissing(db, 'render_queue', 'log_path', 'TEXT');
}

export const migration007: Migration = { version: 7, name: 'own commands', up };
