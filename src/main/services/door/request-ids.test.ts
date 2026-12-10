import { describe, expect, it } from 'vitest';
import { openTestDb } from '../render-queue/sqlite-test-adapter';
import { runMigrations } from '../render-queue/migrations/run-migrations';
import { bodyHash, REQUEST_ID_DAYS, sqliteRequestIds } from './request-ids';

describe('bodyHash', () => {
  it('is the same for the same body whatever the key order, and differs for another body', () => {
    expect(bodyHash({ a: 1, b: { c: [1, 2], d: 'x' } })).toBe(bodyHash({ b: { d: 'x', c: [1, 2] }, a: 1 }));
    expect(bodyHash({ a: 1 })).not.toBe(bodyHash({ a: 2 }));
    expect(bodyHash({ a: [1, 2] })).not.toBe(bodyHash({ a: [2, 1] }));
  });
});

describe('sqliteRequestIds', () => {
  it('finds what it saved, treats SQL in an id as plain text, and drops rows older than 30 days', () => {
    const db = openTestDb();
    runMigrations(db);
    let now = 1_000_000_000_000;
    const table = sqliteRequestIds(db, () => now);
    const sneaky = "x'; DROP TABLE door_requests; --";
    table.save(sneaky, { bodyHash: 'h1', jobId: 'job-1' });
    expect(table.find(sneaky)).toEqual({ bodyHash: 'h1', jobId: 'job-1' });
    expect(table.find('other')).toBeNull();
    now += REQUEST_ID_DAYS * 24 * 3600 * 1000 + 1;
    table.save('later', { bodyHash: 'h2', jobId: 'job-2' });
    expect(table.find(sneaky)).toBeNull();
    expect(table.find('later')).toEqual({ bodyHash: 'h2', jobId: 'job-2' });
  });
});
