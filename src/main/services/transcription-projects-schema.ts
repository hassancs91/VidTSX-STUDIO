import type Database from 'better-sqlite3';

/**
 * Creates the transcription-projects tables and brings an older file up to
 * date. Safe on every open.
 *
 * Columns added for T1 + W1 (GPU e2e run, 2026-11-10) — before them a saved
 * transcript kept only id/start/end/text per segment:
 *  - `transcription_projects.engine`        which engine produced the result
 *  - `transcription_segments.speaker`       the diarized speaker label
 *  - `transcription_segments.words_json`    the segment's timed words (JSON array)
 * All three are nullable, so rows saved before them still load (no words,
 * no speaker, engine read as the legacy default by the renderer).
 */
export function ensureTranscriptionSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS transcription_projects (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      source_file_path TEXT NOT NULL,
      source_file_name TEXT NOT NULL,
      source_file_type TEXT NOT NULL,
      model_id TEXT NOT NULL,
      language TEXT NOT NULL,
      result_language TEXT NOT NULL,
      result_duration REAL NOT NULL,
      result_text TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_transcription_projects_updated_at
      ON transcription_projects(updated_at DESC);

    CREATE TABLE IF NOT EXISTS transcription_segments (
      project_id TEXT NOT NULL REFERENCES transcription_projects(id) ON DELETE CASCADE,
      segment_id INTEGER NOT NULL,
      start_time REAL NOT NULL,
      end_time REAL NOT NULL,
      text TEXT NOT NULL,
      PRIMARY KEY (project_id, segment_id)
    );
  `);

  addColumnIfMissing(db, 'transcription_projects', 'engine', 'TEXT');
  addColumnIfMissing(db, 'transcription_segments', 'speaker', 'TEXT');
  addColumnIfMissing(db, 'transcription_segments', 'words_json', 'TEXT');
}

function addColumnIfMissing(
  db: Database.Database,
  table: string,
  column: string,
  type: string
): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[];
  if (cols.some((c) => c.name === column)) return;
  db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`);
}
