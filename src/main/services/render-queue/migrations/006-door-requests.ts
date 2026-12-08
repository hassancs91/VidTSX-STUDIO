// Migration 6: the door's request ids (T32). A caller's request id points at
// the job it made and a hash of the body, so a retry returns that job instead
// of rendering twice, and the same id with another body is refused.

import type Database from 'better-sqlite3';
import type { Migration } from './types';

function up(db: Database.Database): void {
  db.exec(`CREATE TABLE IF NOT EXISTS door_requests (
    request_id TEXT PRIMARY KEY,
    body_hash TEXT NOT NULL,
    job_id TEXT NOT NULL,
    created_at INTEGER NOT NULL
  )`);
}

export const migration006: Migration = { version: 6, name: 'door request ids', up };
