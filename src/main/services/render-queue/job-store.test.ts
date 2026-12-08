// The job store and its migrations against real SQL: a fresh database built
// from the migrations, a 1.5.3 database opened with its rows intact, and the
// new fields kept across a reopen.

import { describe, expect, it, afterEach } from 'vitest';
import fs from 'fs';
import os from 'os';
import path from 'path';
import { openTestDb } from './sqlite-test-adapter';
import { runMigrations, schemaVersion, RENDER_QUEUE_MIGRATIONS } from './migrations/run-migrations';
import { RenderJobStore } from './job-store';
import type { RenderQueueJob } from '../../../shared/ipc/types';

const dirs: string[] = [];
function tempFile(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rq-store-'));
  dirs.push(dir);
  return path.join(dir, 'render.db');
}
afterEach(() => {
  for (const d of dirs.splice(0)) fs.rmSync(d, { recursive: true, force: true });
});

function job(id: string, over: Partial<RenderQueueJob> = {}): RenderQueueJob {
  return {
    id,
    fileName: 'comp.tsx',
    filePath: 'D:/work/comp.tsx',
    compositionId: 'Main',
    outputPath: 'D:/out/main.mp4',
    codec: 'h264',
    width: 1920,
    height: 1080,
    fps: 30,
    status: 'queued',
    progress: 0,
    framesRendered: 0,
    totalFrames: 0,
    createdAt: 1000,
    ...over,
  };
}

/** The schema exactly as 1.5.3's getDb built it, with no version recorded. */
function build153(file: string): void {
  const db = openTestDb(file);
  db.exec(`
    CREATE TABLE render_queue (
      id TEXT PRIMARY KEY, file_name TEXT NOT NULL, file_path TEXT NOT NULL, bundle_url TEXT,
      composition_id TEXT NOT NULL, output_path TEXT NOT NULL, codec TEXT NOT NULL,
      width INTEGER NOT NULL, height INTEGER NOT NULL, fps INTEGER NOT NULL, crf INTEGER, muted INTEGER,
      scale REAL, every_nth_frame INTEGER, number_of_gif_loops INTEGER, input_props TEXT, transparent INTEGER,
      cpu_usage TEXT, status TEXT NOT NULL, progress REAL NOT NULL, frames_rendered INTEGER NOT NULL,
      total_frames INTEGER NOT NULL, file_size INTEGER, error TEXT, created_at INTEGER NOT NULL, completed_at INTEGER,
      export_engine TEXT, export_source TEXT, started_at INTEGER
    );
    CREATE TABLE render_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT, file_path TEXT NOT NULL, output_path TEXT NOT NULL,
      completed_at INTEGER NOT NULL, file_name TEXT, codec TEXT, width INTEGER, height INTEGER, scale REAL, file_size INTEGER
    );
  `);
  const insert = db.prepare(
    `INSERT INTO render_queue (id, file_name, file_path, composition_id, output_path, codec, width, height, fps,
       input_props, status, progress, frames_rendered, total_frames, file_size, created_at, completed_at, export_engine)
     VALUES (?, 'a.tsx', 'D:/a.tsx', 'A', ?, 'h264', 1280, 720, 30, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  );
  insert.run('render_1_old', 'D:/out/a.mp4', '{"title":"it\'s; DROP TABLE x"}', 'done', 100, 90, 90, 5000, 2000, 2100, null);
  insert.run('render_2_old', 'D:/out/b.mp4', null, 'queued', 0, 0, 0, null, 3000, null, 'remotion');
  db.close();
}

describe('render queue migrations', () => {
  it('builds a fresh database that the store can use', () => {
    const db = openTestDb();
    expect(runMigrations(db)).toEqual(RENDER_QUEUE_MIGRATIONS.map((m) => m.version));
    expect(schemaVersion(db)).toBe(7);
    const store = new RenderJobStore(db);
    store.put(job('a'));
    expect(store.list().map((j) => j.id)).toEqual(['a']);
    expect(runMigrations(db)).toEqual([]); // nothing applies twice
  });

  it('opens a 1.5.3 database with its rows intact and in their old order', () => {
    const file = tempFile();
    build153(file);
    const db = openTestDb(file);
    runMigrations(db);
    const store = new RenderJobStore(db);
    const [first, second] = store.list();
    expect(first).toMatchObject({
      id: 'render_1_old',
      status: 'done',
      framesRendered: 90,
      fileSize: 5000,
      inputProps: { title: "it's; DROP TABLE x" },
      source: 'tsx-creator',
      priority: 1,
      restarts: 0,
    });
    expect(second).toMatchObject({ id: 'render_2_old', status: 'queued', exportEngine: 'remotion', source: 'studio' });
    db.close();
  });
});

describe('RenderJobStore', () => {
  it('keeps GPU backend, hardware acceleration, encoder and report path across a reopen', () => {
    const file = tempFile();
    const first = openTestDb(file);
    runMigrations(first);
    new RenderJobStore(first).put(
      job('k', {
        gpuBackend: 'angle',
        hardwareAcceleration: 'if-possible',
        encoderName: 'h264_nvenc',
        encoderHardwareAccelerated: true,
        reportPath: 'D:/out/main.report.json',
        verifyAgainstEngine: 'remotion',
        status: 'done',
      }),
    );
    first.close();
    const second = openTestDb(file);
    runMigrations(second);
    expect(new RenderJobStore(second).get('k')).toMatchObject({
      gpuBackend: 'angle',
      hardwareAcceleration: 'if-possible',
      encoderName: 'h264_nvenc',
      encoderHardwareAccelerated: true,
      reportPath: 'D:/out/main.report.json',
    });
    second.close();
  });

  it('updates a job in place and clears only finished rows', () => {
    const db = openTestDb();
    runMigrations(db);
    const store = new RenderJobStore(db);
    store.put(job('a', { status: 'done' }));
    store.put(job('b'));
    store.put(job('c', { status: 'error' }));
    store.put({ ...job('a', { status: 'done' }), fileSize: 7 }); // same id keeps its place
    expect(store.list().map((j) => j.id)).toEqual(['a', 'b', 'c']);
    expect(store.clearFinished()).toBe(2);
    expect(store.list().map((j) => j.id)).toEqual(['b']);
  });

  it('treats quotes and SQL words in values as plain text', () => {
    const db = openTestDb();
    runMigrations(db);
    const store = new RenderJobStore(db);
    const name = "x'); DELETE FROM render_queue; --";
    store.put(job('q', { fileName: name }));
    expect(store.get('q')?.fileName).toBe(name);
    expect(store.get("q' OR '1'='1")).toBeNull();
  });
});
