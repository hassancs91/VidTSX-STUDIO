// Brings a render-queue database up to the newest schema. Each migration runs
// once, inside its own transaction, and records its number in `user_version`,
// so a failure leaves the file at the last good version.

import type Database from 'better-sqlite3';
import { migration001 } from './001-initial';
import { migration002 } from './002-queue-in-main';
import { migration003 } from './003-job-source';
import { migration004 } from './004-still-frame';
import { migration005 } from './005-attached-work';
import { migration006 } from './006-door-requests';
import { migration007 } from './007-own-commands';
import { migration008 } from './008-command-approval';
import type { Migration } from './types';

export const RENDER_QUEUE_MIGRATIONS: readonly Migration[] = [migration001, migration002, migration003, migration004, migration005, migration006, migration007, migration008];

export function schemaVersion(db: Database.Database): number {
  return db.pragma('user_version', { simple: true }) as number;
}

/** Apply every migration newer than the file's version. Returns the versions applied. */
export function runMigrations(db: Database.Database, migrations: readonly Migration[] = RENDER_QUEUE_MIGRATIONS): number[] {
  const applied: number[] = [];
  for (const migration of migrations) {
    if (migration.version <= schemaVersion(db)) continue;
    db.transaction(() => {
      migration.up(db);
      db.pragma(`user_version = ${Math.trunc(migration.version)}`);
    })();
    applied.push(migration.version);
  }
  return applied;
}
