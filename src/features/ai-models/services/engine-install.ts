import type { ModelDownloadStatus } from '../hooks/useImageLibrary';
import { describeRuntimeInstall, formatSpeed } from './download-labels';
import { engineBuildLabel } from './engine-row';

/** Which download of an engine build an event belongs to (`metadata.part` / `parts` / `build`). */
export interface EngineInstallPart {
  part: number;
  parts: number;
  build?: string;
}

/** The engine install as the row shows it: one bar across every download of the build. */
export interface EngineInstallStatus extends ModelDownloadStatus {
  part?: number;
  parts?: number;
  build?: string;
  /** Every download is done; the install call has not answered yet. */
  finishing?: boolean;
  /** The install moved to another build on its own (the CUDA build found no CUDA device). */
  switched?: boolean;
}

/** The fields of a download event, or of a running download, that the row reads. */
export interface EngineDownloadSnapshot {
  id: string;
  status: string;
  percent: number;
  speedBps: number;
  etaSeconds: number;
  downloadedBytes?: number;
  totalBytes?: number;
  error?: string;
  metadata?: Record<string, string>;
}

export interface EngineInstallStep {
  /** The bar's new state; null = no install is shown. */
  install: EngineInstallStatus | null;
  /** Set when a download failed. */
  error?: string;
  /** True when the last download of a build finished: read the engine status again. */
  settled?: boolean;
}

export interface EngineInstallOptions {
  /** Bytes of the whole build the event belongs to, when known. */
  buildBytes?: number;
  /** True while this window waits for its own install call: the bar stays until the call answers. */
  keepUntilResolved?: boolean;
}

interface PercentInput {
  percent: number;
  downloadedBytes?: number;
  totalBytes?: number;
  part: EngineInstallPart | null;
  buildBytes?: number;
}

const SHOWN_STATUSES = ['downloading', 'paused', 'extracting', 'queued'] as const;

function clampPercent(value: number): number {
  return Math.min(100, Math.max(0, value));
}

function shownStatus(status: string): ModelDownloadStatus['status'] {
  return SHOWN_STATUSES.find((s) => s === status) ?? 'queued';
}

/** Null when the metadata names no valid part (an older main, or a download of another kind). */
export function readEnginePart(metadata: Record<string, string> | undefined): EngineInstallPart | null {
  const part = Number(metadata?.part);
  const parts = Number(metadata?.parts);
  if (!Number.isInteger(part) || !Number.isInteger(parts) || part < 1 || part > parts) return null;
  return { part, parts, build: metadata?.build };
}

/**
 * Progress of the whole install, 0–100, from one download's progress. Two
 * parts are weighed by their bytes when the build size is known (the CUDA
 * build is a small zip and a large one); otherwise every part gets an equal
 * share. Null = this event does not say (keep the last value).
 */
export function engineInstallPercent({ percent, downloadedBytes, totalBytes, part, buildBytes }: PercentInput): number | null {
  if (percent < 0) return null;
  const own = clampPercent(percent);
  if (!part || part.parts <= 1) return own;

  if (part.parts === 2 && buildBytes !== undefined && buildBytes > 0) {
    const total = totalBytes ?? 0;
    if (total <= 0) return null;
    if (total < buildBytes) {
      const before = part.part === 1 ? 0 : buildBytes - total;
      const done = Math.min(Math.max(downloadedBytes ?? 0, 0), total);
      return clampPercent(((before + done) * 100) / buildBytes);
    }
  }
  return clampPercent(((part.part - 1) * 100 + own) / part.parts);
}

/**
 * One download event applied to the row's install state. A bar keyed on the
 * download type alone would run 0 → 100 once per download; this keeps one bar
 * across the parts of a build and only ends it after the last one.
 */
export function stepEngineInstall(
  prev: EngineInstallStatus | null,
  snap: EngineDownloadSnapshot,
  { buildBytes, keepUntilResolved }: EngineInstallOptions,
): EngineInstallStep {
  if (snap.status === 'failed') return { install: null, error: snap.error || 'Engine download failed' };
  if (snap.status === 'cancelled') return { install: null };

  const part = readEnginePart(snap.metadata);
  const build = part?.build ?? snap.metadata?.build;
  const switchedNow = Boolean(prev?.build && build && prev.build !== build);
  const sameBuild = prev !== null && !switchedNow;

  const lastPart = !part || part.part >= part.parts;
  if (snap.status === 'completed' && lastPart) {
    if (!keepUntilResolved) return { install: null, settled: true };
    return {
      install: {
        progress: 100,
        speedBps: 0,
        etaSeconds: -1,
        status: 'extracting',
        error: null,
        taskId: snap.id,
        part: part?.part,
        parts: part?.parts,
        build,
        finishing: true,
      },
    };
  }

  const completed = snap.status === 'completed';
  const own = engineInstallPercent({
    percent: completed ? 100 : snap.percent,
    downloadedBytes: snap.downloadedBytes,
    totalBytes: snap.totalBytes,
    part,
    buildBytes,
  });
  const kept = sameBuild ? prev.progress : 0;
  // One build's bar never moves backwards (a part that starts, a retry).
  const progress = own === null ? kept : Math.max(own, kept);

  const install: EngineInstallStatus = {
    progress,
    speedBps: completed ? 0 : snap.speedBps,
    etaSeconds: completed ? -1 : snap.etaSeconds,
    status: completed ? 'downloading' : shownStatus(snap.status),
    error: null,
    taskId: snap.id,
    part: part?.part,
    parts: part?.parts,
    build,
  };
  if (switchedNow || (sameBuild && prev.switched)) install.switched = true;
  return { install };
}

/** The one line under the engine's install bar. */
export function describeEngineInstall(install: EngineInstallStatus): string {
  if (install.finishing) return 'Finishing…';
  const of = install.part && install.parts && install.parts > 1 ? ` part ${install.part} of ${install.parts}` : '';

  switch (install.status) {
    case 'queued':
      return of ? `Starting${of}…` : 'Starting…';
    case 'paused':
      return 'Paused';
    case 'extracting':
      return of ? `Extracting${of}…` : 'Extracting…';
    default: {
      const speed = formatSpeed(install.speedBps);
      const tail = `${Math.round(install.progress)}%${speed ? ` · ${speed}` : ''}`;
      if (install.switched && install.build) return `Switching to the ${engineBuildLabel(install.build)} build… ${tail}`;
      return of ? `Downloading${of} · ${tail}` : describeRuntimeInstall(install);
    }
  }
}
