import Database from 'better-sqlite3';
import { app } from 'electron';
import { mkdirSync } from 'fs';
import path from 'path';
import type {
  AiUsageAgentTotal,
  AiUsageEntry,
  AiUsageFilter,
  AiUsageSummary,
  AiFeatureSource,
  AiRequestType,
} from '../../shared/types/ai-usage';
import { logEngine } from '../../logging/log-engine';
import { BILLED_COST_SQL } from '../../shared/ai-usage/plan-providers';

const log = logEngine.createLogger('ai-usage-db');

let db: Database.Database | null = null;

export const MAX_ENTRIES = 10_000;

export function getAiUsageDir(): string {
  return path.join(app.getPath('userData'), 'ai-usage');
}

function getDbPath(): string {
  return path.join(getAiUsageDir(), 'ai-usage.db');
}

export function getDb(): Database.Database {
  if (db) return db;

  try {
    mkdirSync(getAiUsageDir(), { recursive: true });
  } catch {
    // Best-effort; the Database constructor will surface a real failure.
  }

  db = new Database(getDbPath());
  db.pragma('journal_mode = WAL');
  db.pragma('synchronous = NORMAL');

  db.exec(`
    CREATE TABLE IF NOT EXISTS ai_usage_entries (
      id TEXT PRIMARY KEY,
      timestamp TEXT NOT NULL,
      provider TEXT NOT NULL,
      model TEXT NOT NULL,
      feature_source TEXT NOT NULL,
      input_tokens INTEGER NOT NULL,
      output_tokens INTEGER NOT NULL,
      cache_read_input_tokens INTEGER NOT NULL,
      cost_usd REAL NOT NULL,
      duration_ms INTEGER NOT NULL,
      request_type TEXT NOT NULL,
      agent_id TEXT
    );
    CREATE INDEX IF NOT EXISTS idx_ai_usage_timestamp_desc ON ai_usage_entries(timestamp DESC);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_provider ON ai_usage_entries(provider);
    CREATE INDEX IF NOT EXISTS idx_ai_usage_feature_source ON ai_usage_entries(feature_source);
  `);

  addMissingColumns(db);
  db.exec('CREATE INDEX IF NOT EXISTS idx_ai_usage_agent_id ON ai_usage_entries(agent_id);');

  return db;
}

/**
 * Additive migration for a database that predates a column.
 *
 * `CREATE TABLE IF NOT EXISTS` above does nothing to an existing table, so a
 * user upgrading into the agents release has a table with no `agent_id`, and
 * every insert naming it would throw — taking the whole usage log down over a
 * column that only agents fill. Adding it here is safe both ways: SQLite's
 * `ADD COLUMN` is O(1) and the existing rows read back as NULL, which is
 * exactly what "this request was not made for an agent" means.
 *
 * The index is created afterwards, and outside this function, because it names
 * the column and would fail on the same old database if it ran first.
 */
function addMissingColumns(database: Database.Database): void {
  const columns = database.prepare('PRAGMA table_info(ai_usage_entries)').all() as {
    name: string;
  }[];
  const have = new Set(columns.map((c) => c.name));
  if (!have.has('agent_id')) {
    database.exec('ALTER TABLE ai_usage_entries ADD COLUMN agent_id TEXT');
    log.info('Added agent_id to the AI usage table');
  }
}

export function closeDb(): void {
  if (!db) return;
  try {
    db.close();
  } catch (err) {
    log.warn('Failed to close ai-usage DB', {
      err: err instanceof Error ? err.message : String(err),
    });
  }
  db = null;
}

// --- Row mapper ---

interface UsageRow {
  id: string;
  timestamp: string;
  provider: string;
  model: string;
  feature_source: string;
  input_tokens: number;
  output_tokens: number;
  cache_read_input_tokens: number;
  cost_usd: number;
  duration_ms: number;
  request_type: string;
  agent_id: string | null;
}

function rowToEntry(row: UsageRow): AiUsageEntry {
  return {
    id: row.id,
    timestamp: row.timestamp,
    provider: row.provider,
    model: row.model,
    featureSource: row.feature_source as AiFeatureSource,
    inputTokens: row.input_tokens,
    outputTokens: row.output_tokens,
    cacheReadInputTokens: row.cache_read_input_tokens,
    costUsd: row.cost_usd,
    durationMs: row.duration_ms,
    requestType: row.request_type as AiRequestType,
    ...(row.agent_id ? { agentId: row.agent_id } : {}),
  };
}

// --- Filter → WHERE clause ---

interface WhereClause {
  sql: string;
  params: (string | number)[];
}

function buildWhere(filter: AiUsageFilter): WhereClause {
  const conditions: string[] = [];
  const params: (string | number)[] = [];
  if (filter.startDate) {
    conditions.push('timestamp >= ?');
    params.push(filter.startDate);
  }
  if (filter.endDate) {
    conditions.push('timestamp <= ?');
    params.push(filter.endDate);
  }
  if (filter.provider) {
    conditions.push('provider = ?');
    params.push(filter.provider);
  }
  if (filter.featureSource) {
    conditions.push('feature_source = ?');
    params.push(filter.featureSource);
  }
  if (filter.agentId) {
    conditions.push('agent_id = ?');
    params.push(filter.agentId);
  }
  const sql = conditions.length > 0 ? ' WHERE ' + conditions.join(' AND ') : '';
  return { sql, params };
}

// --- CRUD ---

export function insertEntry(entry: AiUsageEntry): void {
  const database = getDb();

  const insert = database.prepare(
    `INSERT INTO ai_usage_entries
       (id, timestamp, provider, model, feature_source, input_tokens, output_tokens,
        cache_read_input_tokens, cost_usd, duration_ms, request_type, agent_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const txn = database.transaction(() => {
    insert.run(
      entry.id,
      entry.timestamp,
      entry.provider,
      entry.model,
      entry.featureSource,
      entry.inputTokens,
      entry.outputTokens,
      entry.cacheReadInputTokens,
      entry.costUsd,
      entry.durationMs,
      entry.requestType,
      entry.agentId ?? null
    );
    enforceMaxEntries(database);
  });
  txn();
}

function enforceMaxEntries(database: Database.Database): void {
  const row = database.prepare('SELECT COUNT(*) AS n FROM ai_usage_entries').get() as { n: number };
  if (row.n <= MAX_ENTRIES) return;
  const overflow = row.n - MAX_ENTRIES;
  database
    .prepare(
      `DELETE FROM ai_usage_entries
       WHERE id IN (
         SELECT id FROM ai_usage_entries
         ORDER BY timestamp ASC, rowid ASC
         LIMIT ?
       )`
    )
    .run(overflow);
}

/** Bulk insert for migrations. Ignores duplicates by id. */
export function bulkInsert(entries: AiUsageEntry[]): void {
  if (entries.length === 0) return;
  const database = getDb();

  const insert = database.prepare(
    `INSERT OR IGNORE INTO ai_usage_entries
       (id, timestamp, provider, model, feature_source, input_tokens, output_tokens,
        cache_read_input_tokens, cost_usd, duration_ms, request_type, agent_id)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  );

  const txn = database.transaction((batch: AiUsageEntry[]) => {
    for (const e of batch) {
      insert.run(
        e.id,
        e.timestamp,
        e.provider,
        e.model,
        e.featureSource,
        e.inputTokens,
        e.outputTokens,
        e.cacheReadInputTokens,
        e.costUsd,
        e.durationMs,
        e.requestType,
        e.agentId ?? null
      );
    }
    enforceMaxEntries(database);
  });
  txn(entries);
}

export function getSummary(filter: AiUsageFilter): AiUsageSummary {
  const database = getDb();
  const where = buildWhere(filter);
  const row = database
    .prepare(
      `SELECT
         COUNT(*) AS total_requests,
         COALESCE(SUM(input_tokens), 0) AS total_input_tokens,
         COALESCE(SUM(output_tokens), 0) AS total_output_tokens,
         COALESCE(SUM(duration_ms), 0) AS total_duration_ms
       FROM ai_usage_entries${where.sql}`
    )
    .get(...where.params) as {
    total_requests: number;
    total_input_tokens: number;
    total_output_tokens: number;
    total_duration_ms: number;
  };
  return {
    totalRequests: row.total_requests,
    totalInputTokens: row.total_input_tokens,
    totalOutputTokens: row.total_output_tokens,
    totalDurationMs: row.total_duration_ms,
  };
}

/**
 * Pull filtered rows needed for chart bucketing. The actual daily/weekly/monthly
 * bucketing runs in JS to preserve the exact (non-ISO) week calculation used
 * by the legacy implementation.
 */
export function getChartRows(filter: AiUsageFilter): {
  timestamp: string;
  provider: string;
  tokens: number;
  costUsd: number;
}[] {
  const database = getDb();
  const where = buildWhere(filter);
  return database
    .prepare(
      `SELECT timestamp, provider, (input_tokens + output_tokens) AS tokens, ${BILLED_COST_SQL} AS costUsd
       FROM ai_usage_entries${where.sql}`
    )
    .all(...where.params) as { timestamp: string; provider: string; tokens: number; costUsd: number }[];
}

export function getLog(
  limit: number,
  offset: number,
  filter: AiUsageFilter
): { entries: AiUsageEntry[]; total: number } {
  const database = getDb();
  const where = buildWhere(filter);

  const totalRow = database
    .prepare(`SELECT COUNT(*) AS n FROM ai_usage_entries${where.sql}`)
    .get(...where.params) as { n: number };

  const rows = database
    .prepare(
      `SELECT * FROM ai_usage_entries${where.sql}
       ORDER BY timestamp DESC, rowid DESC
       LIMIT ? OFFSET ?`
    )
    .all(...where.params, limit, offset) as UsageRow[];

  return {
    entries: rows.map(rowToEntry),
    total: totalRow.n,
  };
}

export function clearAll(): void {
  const database = getDb();
  database.prepare('DELETE FROM ai_usage_entries').run();
}

/**
 * Usage grouped by agent, biggest spender first (agents plan §9).
 *
 * Rows with no `agent_id` are excluded rather than bucketed as "unknown": every
 * request the app makes outside an agent is one of those, so an "unknown" row
 * would simply be the whole rest of the app under a misleading name.
 */
export function getAgentTotals(filter: AiUsageFilter): AiUsageAgentTotal[] {
  const database = getDb();
  const where = buildWhere(filter);
  const clause = where.sql ? `${where.sql} AND agent_id IS NOT NULL` : ' WHERE agent_id IS NOT NULL';
  return database
    .prepare(
      `SELECT
         agent_id AS agentId,
         COUNT(*) AS requests,
         COALESCE(SUM(input_tokens), 0) AS inputTokens,
         COALESCE(SUM(output_tokens), 0) AS outputTokens,
         COALESCE(SUM(cache_read_input_tokens), 0) AS cacheReadInputTokens,
         COALESCE(SUM(${BILLED_COST_SQL}), 0) AS costUsd,
         COALESCE(SUM(CASE WHEN (${BILLED_COST_SQL}) > 0 THEN 1 ELSE 0 END), 0) AS billedRequests
       FROM ai_usage_entries${clause}
       GROUP BY agent_id
       ORDER BY costUsd DESC, requests DESC`
    )
    .all(...where.params) as AiUsageAgentTotal[];
}
