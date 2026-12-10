// The render queue's job records in SQLite: one row per job, written by the
// main-process scheduler only. Every value goes in as a bound parameter.

import type Database from 'better-sqlite3';
import type {
  RenderCodec,
  RenderGpuBackend,
  RenderHardwareAcceleration,
  RenderJobSource,
  RenderQueueJob,
  RenderQueueJobStatus,
} from '../../../shared/ipc/types';
import { isExportEngineId } from '../../../shared/studio/export-engines';
import { isExportSource } from '../../../shared/studio/export-source';
import type { PositionedJob, PositionSwap } from './job-order';
import { parseOwnCommand } from './own-command-column';

interface QueueRow {
  id: string;
  file_name: string;
  file_path: string;
  bundle_url: string | null;
  composition_id: string;
  output_path: string;
  codec: string;
  width: number;
  height: number;
  fps: number;
  crf: number | null;
  muted: number | null;
  scale: number | null;
  every_nth_frame: number | null;
  number_of_gif_loops: number | null;
  input_props: string | null;
  transparent: number | null;
  cpu_usage: string | null;
  export_engine: string | null;
  export_source: string | null;
  verify_against_engine: string | null;
  gpu_backend: string | null;
  hardware_acceleration: string | null;
  encoder_name: string | null;
  encoder_hw: number | null;
  report_path: string | null;
  message: string | null;
  source: string;
  caller_name: string | null;
  priority: number;
  position: number;
  kind: string;
  still_frame: number | null;
  attached: number | null;
  source_ref: string | null;
  command: string | null;
  log_path: string | null;
  approval_asked_at: number | null;
  restarts: number;
  started_at: number | null;
  status: string;
  progress: number;
  frames_rendered: number;
  total_frames: number;
  file_size: number | null;
  error: string | null;
  created_at: number;
  completed_at: number | null;
}

const GPU_BACKENDS: readonly string[] = ['auto', 'angle', 'egl', 'swiftshader', 'swangle', 'vulkan', 'angle-egl'];
const HW_ACCEL: readonly string[] = ['disable', 'if-possible', 'required'];
const SOURCES: readonly string[] = ['tsx-creator', 'studio', 'flow', 'agent', 'outside'];

const undef = <T>(v: T | null): T | undefined => (v === null ? undefined : v);
const bool = (v: number | null): boolean | undefined => (v === null ? undefined : v === 1);
const toInt = (v: boolean | undefined): number | null => (v === undefined ? null : v ? 1 : 0);

function parseInputProps(raw: string | null): Record<string, unknown> | undefined {
  if (!raw) return undefined;
  try {
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed === 'object' && parsed !== null && !Array.isArray(parsed)) return parsed as Record<string, unknown>;
  } catch {
    // A malformed value reads as "no props" rather than losing the row.
  }
  return undefined;
}

/** A row's source; anything unknown (an old 'app' row) reads by its engine. */
function sourceOf(row: QueueRow): RenderJobSource {
  if (SOURCES.includes(row.source)) return row.source as RenderJobSource;
  return row.export_engine ? 'studio' : 'tsx-creator';
}

function rowToJob(row: QueueRow): PositionedJob {
  return {
    id: row.id,
    fileName: row.file_name,
    filePath: row.file_path,
    bundleUrl: undef(row.bundle_url),
    compositionId: row.composition_id,
    outputPath: row.output_path,
    codec: row.codec as RenderCodec,
    width: row.width,
    height: row.height,
    fps: row.fps,
    crf: undef(row.crf),
    muted: bool(row.muted),
    scale: undef(row.scale),
    everyNthFrame: undef(row.every_nth_frame),
    numberOfGifLoops: row.number_of_gif_loops,
    inputProps: parseInputProps(row.input_props),
    transparent: bool(row.transparent),
    cpuUsage: row.cpu_usage,
    gpuBackend: row.gpu_backend && GPU_BACKENDS.includes(row.gpu_backend) ? (row.gpu_backend as RenderGpuBackend) : undefined,
    hardwareAcceleration:
      row.hardware_acceleration && HW_ACCEL.includes(row.hardware_acceleration)
        ? (row.hardware_acceleration as RenderHardwareAcceleration)
        : undefined,
    exportEngine: isExportEngineId(row.export_engine) ? row.export_engine : undefined,
    verifyAgainstEngine: isExportEngineId(row.verify_against_engine) ? row.verify_against_engine : undefined,
    exportSource: isExportSource(row.export_source) ? row.export_source : undefined,
    encoderName: undef(row.encoder_name),
    encoderHardwareAccelerated: bool(row.encoder_hw),
    reportPath: undef(row.report_path),
    message: undef(row.message),
    source: sourceOf(row),
    callerName: undef(row.caller_name),
    priority: row.priority,
    position: row.position,
    kind: row.kind === 'still' || row.kind === 'probe' || row.kind === 'command' ? row.kind : 'render',
    stillFrame: undef(row.still_frame),
    attached: row.attached === 1 ? true : undefined,
    sourceRef: undef(row.source_ref),
    command: parseOwnCommand(row.command),
    logPath: undef(row.log_path),
    approvalAskedAt: undef(row.approval_asked_at),
    restarts: row.restarts,
    startedAt: undef(row.started_at),
    status: row.status as RenderQueueJobStatus,
    progress: row.progress,
    framesRendered: row.frames_rendered,
    totalFrames: row.total_frames,
    fileSize: undef(row.file_size),
    error: undef(row.error),
    createdAt: row.created_at,
    completedAt: undef(row.completed_at),
  };
}

function jobToParams(j: RenderQueueJob, position: number): Record<string, unknown> {
  return {
    id: j.id,
    file_name: j.fileName,
    file_path: j.filePath,
    bundle_url: j.bundleUrl ?? null,
    composition_id: j.compositionId,
    output_path: j.outputPath,
    codec: j.codec,
    width: j.width,
    height: j.height,
    fps: j.fps,
    crf: j.crf ?? null,
    muted: toInt(j.muted),
    scale: j.scale ?? null,
    every_nth_frame: j.everyNthFrame ?? null,
    number_of_gif_loops: j.numberOfGifLoops ?? null,
    input_props: j.inputProps ? JSON.stringify(j.inputProps) : null,
    transparent: toInt(j.transparent),
    cpu_usage: j.cpuUsage ?? null,
    export_engine: j.exportEngine ?? null,
    export_source: j.exportSource ?? null,
    verify_against_engine: j.verifyAgainstEngine ?? null,
    gpu_backend: j.gpuBackend ?? null,
    hardware_acceleration: j.hardwareAcceleration ?? null,
    encoder_name: j.encoderName ?? null,
    encoder_hw: toInt(j.encoderHardwareAccelerated),
    report_path: j.reportPath ?? null,
    message: j.message ?? null,
    source: j.source ?? (j.exportEngine ? 'studio' : 'tsx-creator'),
    caller_name: j.callerName ?? null,
    priority: j.priority ?? 1,
    kind: j.kind ?? 'render',
    still_frame: j.stillFrame ?? null,
    attached: j.attached ? 1 : null,
    source_ref: j.sourceRef ?? null,
    command: j.command ? JSON.stringify(j.command) : null,
    log_path: j.logPath ?? null,
    approval_asked_at: j.approvalAskedAt ?? null,
    position,
    restarts: j.restarts ?? 0,
    started_at: j.startedAt ?? null,
    status: j.status,
    progress: j.progress,
    frames_rendered: j.framesRendered,
    total_frames: j.totalFrames,
    file_size: j.fileSize ?? null,
    error: j.error ?? null,
    created_at: j.createdAt,
    completed_at: j.completedAt ?? null,
  };
}

const FINISHED: readonly RenderQueueJobStatus[] = ['done', 'error', 'cancelled'];

/** The Queue screen's order in SQL (the same rule as compareScreenOrder):
 *  running by start time, waiting by priority then position, finished newest first. */
const SCREEN_ORDER = `
  CASE status WHEN 'rendering' THEN 0 WHEN 'queued' THEN 1 ELSE 2 END ASC,
  CASE WHEN status = 'rendering' THEN COALESCE(started_at, 0) ELSE 0 END ASC,
  CASE WHEN status = 'queued' THEN -priority ELSE 0 END ASC,
  CASE WHEN status IN ('rendering', 'queued') THEN position ELSE 0 END ASC,
  CASE WHEN status = 'queued' THEN created_at ELSE 0 END ASC,
  CASE WHEN status IN ('rendering', 'queued') THEN 0 ELSE -COALESCE(completed_at, created_at) END ASC,
  position DESC`;

/** Read and write render jobs. Stateless apart from the database handle. */
export class RenderJobStore {
  constructor(private readonly db: Database.Database) {}

  /** Every job in queue order (main-process use only; windows read pages). */
  list(): PositionedJob[] {
    const rows = this.db.prepare('SELECT * FROM render_queue ORDER BY position ASC, created_at ASC').all() as QueueRow[];
    return rows.map(rowToJob);
  }

  /** One page of rows in screen order. */
  page(offset: number, limit: number): PositionedJob[] {
    const rows = this.db.prepare(`SELECT * FROM render_queue ORDER BY ${SCREEN_ORDER} LIMIT ? OFFSET ?`).all(limit, offset) as QueueRow[];
    return rows.map(rowToJob);
  }

  count(): number {
    return (this.db.prepare('SELECT COUNT(*) AS n FROM render_queue').get() as { n: number }).n;
  }

  /** Two jobs swap places, both or neither (one transaction). */
  swapPositions(swap: PositionSwap): void {
    const set = this.db.prepare('UPDATE render_queue SET position = ? WHERE id = ?');
    this.db.transaction(() => {
      for (const { id, position } of [swap.a, swap.b]) {
        if (set.run(position, id).changes !== 1) throw new Error(`Render job ${id} is gone`);
      }
    })();
  }

  get(id: string): PositionedJob | null {
    const row = this.db.prepare('SELECT * FROM render_queue WHERE id = ?').get(id) as QueueRow | undefined;
    return row ? rowToJob(row) : null;
  }

  /** Insert a new job, or replace the row with the same id, keeping its place. */
  put(job: RenderQueueJob): void {
    const existing = this.db.prepare('SELECT position FROM render_queue WHERE id = ?').get(job.id) as
      | { position: number }
      | undefined;
    const position = existing?.position ?? this.nextPosition();
    const params = jobToParams(job, position);
    const cols = Object.keys(params);
    this.db
      .prepare(`INSERT OR REPLACE INTO render_queue (${cols.join(', ')}) VALUES (${cols.map((c) => `@${c}`).join(', ')})`)
      .run(params);
  }

  /** Remove every finished row (done, failed, cancelled). Output files are never touched. */
  clearFinished(): number {
    const marks = FINISHED.map(() => '?').join(', ');
    return this.db.prepare(`DELETE FROM render_queue WHERE status IN (${marks})`).run(...FINISHED).changes;
  }

  private nextPosition(): number {
    const row = this.db.prepare('SELECT COALESCE(MAX(position), 0) AS p FROM render_queue').get() as { p: number };
    return row.p + 1;
  }
}

export function isFinishedStatus(status: RenderQueueJobStatus): boolean {
  return FINISHED.includes(status);
}
