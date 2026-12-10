// The door's request-id table (T32): request id -> the job it made and a hash
// of the body that made it. Kept in the render queue's database (migration 6)
// so a retry after a restart still finds its job; rows older than 30 days go.
// Every query passes its values as parameters.

import { createHash } from 'crypto';
import type Database from 'better-sqlite3';

export const REQUEST_ID_DAYS = 30;

export interface RequestRecord {
  bodyHash: string;
  jobId: string;
}

export interface RequestIdTable {
  find(requestId: string): RequestRecord | null;
  save(requestId: string, record: RequestRecord): void;
}

/** JSON with object keys sorted, so the same body always hashes the same. */
function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>).filter(([, v]) => v !== undefined);
    entries.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value) ?? 'null';
}

export function bodyHash(body: unknown): string {
  return createHash('sha256').update(canonical(body)).digest('hex');
}

export function sqliteRequestIds(db: Database.Database, now: () => number = Date.now): RequestIdTable {
  return {
    find(requestId) {
      const row = db.prepare('SELECT body_hash, job_id FROM door_requests WHERE request_id = ?').get(requestId) as
        | { body_hash: string; job_id: string }
        | undefined;
      return row ? { bodyHash: row.body_hash, jobId: row.job_id } : null;
    },
    save(requestId, record) {
      const at = now();
      db.prepare('DELETE FROM door_requests WHERE created_at < ?').run(at - REQUEST_ID_DAYS * 24 * 3600 * 1000);
      db.prepare('INSERT OR REPLACE INTO door_requests (request_id, body_hash, job_id, created_at) VALUES (?, ?, ?, ?)').run(
        requestId,
        record.bodyHash,
        record.jobId,
        at,
      );
    },
  };
}

/** For tests: the same table in memory. */
export function memoryRequestIds(): RequestIdTable {
  const rows = new Map<string, RequestRecord>();
  return { find: (id) => rows.get(id) ?? null, save: (id, record) => void rows.set(id, record) };
}
