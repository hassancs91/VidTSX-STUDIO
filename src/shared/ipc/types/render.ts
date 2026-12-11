import type { ExportEngineId } from '../../studio/export-engines';

// ─── Render operations ───
// Render operations
// 'webp' renders an animated WebP via the frame-sequence pipeline in
// src/main/services/webp/ (no Remotion codec exists for it). For that codec
// only, `crf` carries the WebP quality 1–100 (higher = better, 100 =
// lossless) instead of an ffmpeg CRF — reusing the field keeps the queue DB
// schema and IPC contracts unchanged.
export type RenderCodec = 'h264' | 'h265' | 'vp8' | 'vp9' | 'gif' | 'prores' | 'webp';

// Maps to Chromium's --use-gl flag, passed via Remotion's chromiumOptions.gl.
// Software backends (swangle/swiftshader) work everywhere; GPU backends
// (angle/angle-egl/egl/vulkan) need compatible drivers and may crash.
// 'auto' (the default since TSX Builder P2 part 2) is resolved in main to the
// backend probed once per app run: angle where the GPU draws WebGL, swangle
// where it does not (main/services/gl-backend-probe.ts).
export type RenderGpuBackend = 'auto' | 'swangle' | 'swiftshader' | 'angle' | 'angle-egl' | 'egl' | 'vulkan';

// Maps to Remotion's renderMedia({ hardwareAcceleration }). 'if-possible' uses
// GPU video encoders (NVENC/QSV/AMF/VideoToolbox) when available and falls
// back to CPU when the encoder does not open here (main/services/hw-encoder-probe.ts). 'required' fails if no hardware encoder is available.
export type RenderHardwareAcceleration = 'disable' | 'if-possible' | 'required';

export interface RenderStartRequest {
  filePath: string;
  bundleUrl?: string;
  compositionId: string;
  outputPath: string;
  codec: RenderCodec;
  width: number;
  height: number;
  fps: number;
  crf?: number;
  muted?: boolean;
  scale?: number;
  everyNthFrame?: number;
  numberOfGifLoops?: number | null;
  inputProps?: Record<string, unknown>;
  transparent?: boolean;
  cpuUsage?: string | null;
  gpuBackend?: RenderGpuBackend;
  hardwareAcceleration?: RenderHardwareAcceleration;
  /** Studio exports only: route through this export engine + the shared
   *  finishing stage (docs/export-engines-plan.md). Absent = the plain
   *  Remotion render every other composition gets. */
  exportEngine?: ExportEngineId;
  /** Dev verification mode (D5): also export through this engine and report
   *  the pixel diff + audio offset between the two. Ignored in packaged builds. */
  verifyAgainstEngine?: ExportEngineId;
}

export interface RenderStartResponse {
  success: boolean;
  jobId?: string;
  error?: string;
}

export interface RenderCancelRequest {
  jobId: string;
}

export interface RenderCancelResponse {
  success: boolean;
  error?: string;
}

// 'finishing' = the export engines' shared finishing stage (audio pass + mux);
// 'verifying' = the dev-only second export + diff (D5).
export type RenderPhase = 'preparing' | 'extracting_audio' | 'bundling' | 'rendering' | 'finishing' | 'verifying';

export interface RenderProgressEvent {
  jobId: string;
  phase: RenderPhase;
  percent: number;
  framesRendered?: number;
  totalFrames?: number;
  message?: string;
}

export interface RenderCompleteEvent {
  jobId: string;
  success: boolean;
  outputPath?: string;
  fileSize?: number;
  error?: string;
  /** Engine notes for the queue record (e.g. the verification summary). */
  message?: string;
  /** Verification report (D5) written beside the export, when it ran. */
  reportPath?: string;
}

// Fired once per render when ffmpeg's encoder choice is resolved — lets the
// UI show whether 'if-possible' actually engaged a hardware encoder (NVENC/
// QSV/AMF/VideoToolbox) or fell back to CPU (libx264/libx265).
export interface RenderEncoderResolvedEvent {
  jobId: string;
  encoderName: string;
  hardwareAccelerated: boolean;
}

export type RenderJobStatus = 'pending' | 'rendering' | 'completed' | 'failed' | 'cancelled';

export interface RenderJob {
  jobId: string;
  compositionId: string;
  outputPath: string;
  status: RenderJobStatus;
  progress: number;
  error?: string;
}

export interface RenderQueueGetRequest {}

export interface RenderQueueGetResponse {
  jobs: RenderJob[];
}

// ─── Render queue persistence types ───
// Render queue persistence types
export type RenderQueueJobStatus = 'queued' | 'rendering' | 'done' | 'error' | 'cancelled';

export interface RenderQueueJob {
  id: string;
  fileName: string;
  filePath: string;
  bundleUrl?: string;
  compositionId: string;
  outputPath: string;
  codec: RenderCodec;
  width: number;
  height: number;
  fps: number;
  crf?: number;
  muted?: boolean;
  scale?: number;
  everyNthFrame?: number;
  numberOfGifLoops?: number | null;
  inputProps?: Record<string, unknown>;
  transparent?: boolean;
  cpuUsage?: string | null;
  gpuBackend?: RenderGpuBackend;
  hardwareAcceleration?: RenderHardwareAcceleration;
  exportEngine?: ExportEngineId;
  verifyAgainstEngine?: ExportEngineId;
  /** Studio exports: 'proxy' = a draft read from the preview proxies (queue-row badge). */
  exportSource?: import('../../studio/export-source').ExportSource;
  /** Free text the engine attached on completion (verification summary, D4 notice). */
  message?: string;
  reportPath?: string;
  // Resolved once ffmpeg starts — ground truth about whether the HW-encoding
  // preference actually picked a hardware encoder or fell back to CPU.
  encoderName?: string;
  encoderHardwareAccelerated?: boolean;
  status: RenderQueueJobStatus;
  progress: number;
  framesRendered: number;
  totalFrames: number;
  fileSize?: number;
  error?: string;
  createdAt: number;
  // Stamped when the job transitions from 'queued' to 'rendering'. Distinct
  // from createdAt (which is when the job was added to the queue) so elapsed
  // time and avg FPS can be computed from actual render-start.
  startedAt?: number;
  completedAt?: number;
  /** Who asked for it (PLAN step 2's source label). */
  source?: RenderJobSource;
  /** An outside caller's own name for itself (unverified: 1.6.0 has one token),
   *  or the name of the flow that asked (T22). */
  callerName?: string;
  /** What inside the source the job belongs to, e.g. a flow run's id (T22). */
  sourceRef?: string;
  /** Work an in-app feature runs inside a queue slot (a flow's render, the
   *  builder's stills, T22/T23). It cannot run again once its caller is gone,
   *  so it has no Retry and fails if the app closed before it finished. */
  attached?: boolean;
  /** 0 low, 1 normal, 2 high (PLAN step 2). */
  priority?: number;
  /** How many times the app closed while this job was rendering (PLAN step 1). */
  restarts?: number;
  /** A waiting job: why it has not started yet (worked out by main, never stored). */
  waitReason?: RenderWaitReason;
  /** waitReason 'disk': the nearly full drive the job writes to ('D:'). */
  waitDrive?: string;
  /** 'render' (heavy) unless a still or a builder probe (light lane, T15). */
  kind?: RenderJobKind;
  /** A still: the frame it shows. */
  stillFrame?: number;
  /** A rendering job that is paused (T20; worked out by main, never stored). */
  runPaused?: boolean;
  /** kind 'command' (T36): the project's own command and the folder it runs in. */
  command?: OwnCommandSpec;
  /** kind 'command': the command's full log, kept beside the queue's data (T36). */
  logPath?: string;
  /** kind 'command': set while the job waits for the user's yes to a new
   *  command (T37, D9); when the app asked. A job with it never starts. */
  approvalAskedAt?: number;
}

/** A project's own render command (T36): run with no shell, in its folder. */
export interface OwnCommandSpec {
  /** The folder it runs in (an allowed folder or one below it). */
  folder: string;
  /** The program as the caller wrote it (`node`, `python`, a path to an .exe). */
  program: string;
  /** Every argument after the program, each passed as plain text. */
  args: string[];
  /** The file the caller says the command writes (absent: the newest video
   *  written in the folder while it ran is reported). */
  output?: string;
}

/** What a job makes: a video (heavy), or a still / builder probe (light, T15),
 *  or a project's own render command (heavy, T36). */
export type RenderJobKind = 'render' | 'still' | 'probe' | 'command';

/** Where a job came from: the screen that submitted it, an agent or an outside caller. */
export type RenderJobSource = 'tsx-creator' | 'studio' | 'flow' | 'agent' | 'outside';

/** Why a waiting job waits: the limit is full, the queue is paused, the output
 *  drive is nearly full, or its command needs the user's approval. */
export type RenderWaitReason = 'limit' | 'paused' | 'disk' | 'approval';

/** Job priority: 0 low, 1 normal, 2 high. */
export type RenderJobPriority = 0 | 1 | 2;

/** What a window asks the main-process queue to render. Main picks the id
 *  (unless an agent supplies its artifact's job id) and the default output path. */
export interface RenderQueueSubmitRequest {
  id?: string;
  outputPath?: string;
  filePath: string;
  fileName: string;
  bundleUrl?: string;
  compositionId: string;
  codec: RenderCodec;
  width: number;
  height: number;
  fps: number;
  crf?: number;
  muted?: boolean;
  scale?: number;
  everyNthFrame?: number;
  numberOfGifLoops?: number | null;
  inputProps?: Record<string, unknown>;
  transparent?: boolean;
  cpuUsage?: string | null;
  gpuBackend?: RenderGpuBackend;
  hardwareAcceleration?: RenderHardwareAcceleration;
  exportEngine?: ExportEngineId;
  verifyAgainstEngine?: ExportEngineId;
  exportSource?: import('../../studio/export-source').ExportSource;
  /** 'app' (older callers) is read as Studio when an export engine is set, else TSX Creator. */
  source?: RenderJobSource | 'app';
  /** 'still' renders one frame as a PNG in the light lane (T15). */
  kind?: 'render' | 'still';
  /** A still's frame (default 0; past the end means the last frame). */
  stillFrame?: number;
}

export interface RenderQueueSubmitResponse {
  success: boolean;
  job?: RenderQueueJob;
  error?: string;
}

/** One page of the queue in screen order (running, waiting in start order,
 *  then finished, newest first). */
export interface RenderQueueListRequest {
  offset?: number;
  /** Rows on this page (default 50, at most 100). */
  limit?: number;
}

export interface RenderQueueListResponse {
  jobs: RenderQueueJob[];
  /** Rows in the whole queue. */
  total: number;
  offset: number;
  /** The whole queue is paused (T18). */
  paused?: boolean;
  error?: string;
}

export interface RenderQueueMoveRequest {
  id: string;
  direction: 'up' | 'down';
}

export interface RenderQueuePriorityRequest {
  id: string;
  priority: RenderJobPriority;
}

/** Pause or resume the whole queue (T18). */
export interface RenderQueuePausedRequest {
  paused: boolean;
}

export interface RenderQueueJobRequest {
  id: string;
}

export interface RenderQueueActionResponse {
  success: boolean;
  error?: string;
}

/** Settings › Render queue (T14). */
export interface RenderQueueLimits {
  /** Heavy renders running at once. */
  heavyAtOnce: number;
  /** Cores no render may use. */
  coresFree: number;
  /** Stills and builder probes running at once beside the renders (T15). */
  lightAtOnce: number;
  /** Free space (GB) an output drive must keep before a job on it starts (T16). */
  diskFloorGb: number;
  /** Cores on this PC (read only). */
  totalCores: number;
}

export interface RenderQueueLimitsResponse {
  success: boolean;
  limits?: RenderQueueLimits;
  error?: string;
}

export interface RenderQueueLimitsSetRequest {
  heavyAtOnce?: number;
  coresFree?: number;
  lightAtOnce?: number;
  diskFloorGb?: number;
}

/** Pushed to every window whenever a job is added, starts, ends, moves or is
 *  cleared. It carries no rows: each window reads the pages it shows. */
export interface RenderQueueChangedEvent {
  total: number;
  /** The whole queue is paused (T18). */
  paused: boolean;
}

export interface RenderQueueSaveRequest {
  jobs: RenderQueueJob[];
}

export interface RenderQueueSaveResponse {
  success: boolean;
  error?: string;
}

export interface RenderQueueLoadResponse {
  jobs: RenderQueueJob[];
  error?: string;
}

export interface RenderOpenFileRequest {
  filePath: string;
}

export interface RenderOpenFileResponse {
  success: boolean;
  error?: string;
}

export interface RenderOpenFolderRequest {
  filePath: string;
}

export interface RenderOpenFolderResponse {
  success: boolean;
  error?: string;
}

export interface RenderGetVideosDirResponse {
  path: string;
}

export interface RenderHistoryEntry {
  filePath: string;       // TSX source path that was rendered
  outputPath: string;     // resulting video file path
  completedAt: number;    // ms timestamp
  // Optional metadata — present on entries written by newer builds so the
  // Render tab can display history-sourced items with parity to queue jobs.
  fileName?: string;
  codec?: string;
  width?: number;
  height?: number;
  scale?: number;
  fileSize?: number;
  // Populated by the loader; indicates whether outputPath still exists on disk.
  exists?: boolean;
}

export interface RenderHistoryLoadResponse {
  entries: RenderHistoryEntry[];
  error?: string;
}

export interface RenderHistoryAppendRequest {
  entry: RenderHistoryEntry;
}

export interface RenderHistoryAppendResponse {
  success: boolean;
  error?: string;
}

// ─── Render CPU usage ───
export type RenderCpuUsage = 'low' | 'medium' | 'high' | 'max';
