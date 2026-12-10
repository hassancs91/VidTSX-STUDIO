// Test-only: the slice of better-sqlite3's API the render queue uses, over
// node:sqlite. better-sqlite3 is built for Electron's ABI, so vitest (plain
// Node) cannot load it; this lets the store and migrations run real SQL.

import { DatabaseSync } from 'node:sqlite';
import type Database from 'better-sqlite3';

class NodeSqliteAdapter {
  private readonly inner: DatabaseSync;

  constructor(file: string) {
    this.inner = new DatabaseSync(file);
  }

  pragma(text: string, options?: { simple?: boolean }): unknown {
    if (text.includes('=')) {
      this.inner.exec(`PRAGMA ${text}`);
      return undefined;
    }
    const row = this.inner.prepare(`PRAGMA ${text}`).get() as Record<string, unknown> | undefined;
    return options?.simple ? (row ? Object.values(row)[0] : undefined) : row;
  }

  exec(sql: string): void {
    this.inner.exec(sql);
  }

  prepare(sql: string) {
    return this.inner.prepare(sql);
  }

  transaction<TArgs extends unknown[], R>(fn: (...args: TArgs) => R) {
    return (...args: TArgs): R => {
      this.inner.exec('BEGIN');
      try {
        const out = fn(...args);
        this.inner.exec('COMMIT');
        return out;
      } catch (err) {
        this.inner.exec('ROLLBACK');
        throw err;
      }
    };
  }

  close(): void {
    this.inner.close();
  }
}

/** A database for tests (`:memory:` or a file path), typed as better-sqlite3. */
export function openTestDb(file = ':memory:'): Database.Database {
  return new NodeSqliteAdapter(file) as unknown as Database.Database;
}
