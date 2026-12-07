import type Database from 'better-sqlite3';

/** Add a column unless it is already there. Table, column and type are fixed
 *  strings from migration files, never user input. */
export function addColumnIfMissing(db: Database.Database, table: string, column: string, type: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>;
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
  }
}
