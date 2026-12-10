import type Database from 'better-sqlite3';

/** One schema change to the render queue's database, applied once, in order. */
export interface Migration {
  /** 1, 2, 3 … — stored in SQLite's `user_version` once applied. */
  version: number;
  name: string;
  up(db: Database.Database): void;
}
