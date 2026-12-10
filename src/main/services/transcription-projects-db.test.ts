// T1 + W1 (GPU e2e run, 2026-11-10): a saved transcript kept only
// id/start/end/text per segment, so a reopened transcript had no word times,
// no speakers, and (for cloud engines) no engine. Real SQL against a real file
// through the node:sqlite adapter the other *-db tests use, because
// better-sqlite3 is built for Electron's ABI.
//
// No transcript fixture file exists in the repo: the fixture below has the
// shape the providers hand the Transcribe screen (ElevenLabs-style speaker
// labels, whisper-style token confidences, one zero-length word).

import { describe, expect, it, beforeEach, afterEach, vi } from 'vitest';
import { DatabaseSync } from 'node:sqlite';
import fs from 'fs';
import os from 'os';
import path from 'path';
import type { TranscriptionProjectData } from '../../shared/ipc/types';

let userData = '';
vi.mock('electron', () => ({
  app: { getPath: () => userDataForMock() },
}));

vi.mock('better-sqlite3', () => ({ default: adaptNodeSqlite() }));

function adaptNodeSqlite() {
  return class Adapter {
    private readonly inner: DatabaseSync;
    constructor(file: string) {
      this.inner = new DatabaseSync(file);
    }
    pragma(text: string): unknown {
      return this.inner.exec(`PRAGMA ${text}`);
    }
    exec(sql: string): void {
      this.inner.exec(sql);
    }
    prepare(sql: string) {
      return this.inner.prepare(sql);
    }
    transaction<TArgs extends unknown[]>(fn: (...args: TArgs) => void) {
      return (...args: TArgs) => {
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
  };
}

function userDataForMock(): string {
  return userData;
}

import * as db from './transcription-projects-db';

function dbFile(): string {
  return path.join(db.getProjectsDir(), 'transcription.db');
}

const PROJECT: TranscriptionProjectData = {
  id: 'proj-panel',
  name: 'panel-5min',
  sourceFilePath: 'C:\\media\\panel-5min.m4a',
  sourceFileName: 'panel-5min.m4a',
  sourceFileType: 'audio',
  engine: 'elevenlabs',
  modelId: 'elevenlabs/scribe_v2',
  language: 'eng',
  result: {
    language: 'eng',
    duration: 4.2,
    text: 'Hello world. Hi there.',
    segments: [
      {
        id: 0,
        start: 0.1,
        end: 0.9,
        text: 'Hello world.',
        speaker: 'speaker_0',
        words: [
          { text: 'Hello', start: 0.1, end: 0.4, confidence: 0.98 },
          { text: 'world.', start: 0.5, end: 0.9 },
        ],
      },
      {
        id: 1,
        start: 1.2,
        end: 2.0,
        text: 'Hi there.',
        speaker: 'speaker_1',
        words: [
          { text: 'Hi', start: 1.2, end: 1.2 },
          { text: 'there.', start: 1.3, end: 2.0, confidence: 0.5 },
        ],
      },
    ],
  },
  createdAt: 1_700_000_000_000,
  updatedAt: 1_700_000_000_500,
};

/** The two tables exactly as they shipped before T1, with one saved project. */
function createLegacyDb(): void {
  fs.mkdirSync(db.getProjectsDir(), { recursive: true });
  const legacy = new DatabaseSync(dbFile());
  legacy.exec(`
    CREATE TABLE transcription_projects (
      id TEXT PRIMARY KEY, name TEXT NOT NULL, source_file_path TEXT NOT NULL,
      source_file_name TEXT NOT NULL, source_file_type TEXT NOT NULL, model_id TEXT NOT NULL,
      language TEXT NOT NULL, result_language TEXT NOT NULL, result_duration REAL NOT NULL,
      result_text TEXT NOT NULL, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL
    );
    CREATE TABLE transcription_segments (
      project_id TEXT NOT NULL REFERENCES transcription_projects(id) ON DELETE CASCADE,
      segment_id INTEGER NOT NULL, start_time REAL NOT NULL, end_time REAL NOT NULL,
      text TEXT NOT NULL, PRIMARY KEY (project_id, segment_id)
    );
  `);
  legacy
    .prepare(
      `INSERT INTO transcription_projects VALUES
       ('old', 'Old talk', 'C:\\a.mp4', 'a.mp4', 'video', 'base', 'en', 'en', 3, 'Old words', 1, 2)`
    )
    .run();
  legacy.prepare("INSERT INTO transcription_segments VALUES ('old', 0, 0, 3, 'Old words')").run();
  legacy.close();
}

beforeEach(() => {
  userData = fs.mkdtempSync(path.join(os.tmpdir(), 'vidtsx-transcripts-'));
});

afterEach(() => {
  db.closeDb();
  fs.rmSync(userData, { recursive: true, force: true });
});

describe('saved transcripts keep what the run returned (T1 + W1)', () => {
  it('round-trips word times, confidences, speakers and the engine', async () => {
    await db.saveTranscriptionProject(PROJECT);
    db.closeDb(); // reopen from disk, like a restart
    const loaded = await db.loadTranscriptionProject(PROJECT.id);
    expect(loaded).toEqual(PROJECT);
  });

  it('a re-save replaces the segments and their words wholesale', async () => {
    await db.saveTranscriptionProject(PROJECT);
    const resaved: TranscriptionProjectData = {
      ...PROJECT,
      result: { ...PROJECT.result, segments: [{ id: 0, start: 0, end: 1, text: 'Plain.' }] },
    };
    await db.saveTranscriptionProject(resaved);
    const loaded = await db.loadTranscriptionProject(PROJECT.id);
    expect(loaded?.result.segments).toEqual([{ id: 0, start: 0, end: 1, text: 'Plain.' }]);
    expect((await db.listTranscriptionProjects())[0]?.segmentCount).toBe(1);
  });
});

describe('a database from before T1', () => {
  it('opens, still loads the old project, and saves words from then on', async () => {
    createLegacyDb();

    const old = await db.loadTranscriptionProject('old');
    expect(old?.engine).toBeUndefined(); // the hook reads a missing engine as legacy 'whisper'
    expect(old?.result.segments).toEqual([{ id: 0, start: 0, end: 3, text: 'Old words' }]);

    await db.saveTranscriptionProject(PROJECT);
    expect(await db.loadTranscriptionProject(PROJECT.id)).toEqual(PROJECT);
    expect((await db.listTranscriptionProjects()).map((p) => p.id).sort()).toEqual(['old', 'proj-panel']);
  });

  it('drops an unreadable words column instead of failing the load', async () => {
    await db.saveTranscriptionProject(PROJECT);
    db.closeDb();
    const raw = new DatabaseSync(dbFile());
    raw.prepare("UPDATE transcription_segments SET words_json = 'not json' WHERE segment_id = 0").run();
    raw.prepare(`UPDATE transcription_segments SET words_json = '[{"text":1}]' WHERE segment_id = 1`).run();
    raw.close();

    const loaded = await db.loadTranscriptionProject(PROJECT.id);
    expect(loaded?.result.segments.map((s) => s.words)).toEqual([undefined, undefined]);
    expect(loaded?.result.segments.map((s) => s.speaker)).toEqual(['speaker_0', 'speaker_1']);
  });
});
