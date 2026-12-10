import type { SystemRuntimeIpc } from '@shared/ipc/types';
import {
  describeEngineInstall,
  stepEngineInstall,
  type EngineDownloadSnapshot,
  type EngineInstallStatus,
} from './engine-install';
import { engineRowState, type EngineRowStatus } from './engine-row';

/** The download bar of one row on the Overview's Runtimes table. */
export interface RuntimeInstallProgress {
  /** 0–100; null while queued or extracting. */
  percent: number | null;
  label: string;
}

export interface EngineTableOptions {
  /** The engine status as main reports it; null when it was not read. */
  status: EngineRowStatus | null;
  /** True while this window waits for its own install call. */
  pending: boolean;
}

export interface EngineTableStep {
  /** The engine install to carry into the next event; null = none is shown. */
  install: EngineInstallStatus | null;
  /** What the row's bar shows; null = no bar. */
  progress: RuntimeInstallProgress | null;
  /** Set when a download failed. */
  error?: string;
  /** True when the bar ended (done, failed, cancelled): read the runtimes again. */
  refresh: boolean;
}

export type RuntimeBadgeTone = 'accent' | 'success' | 'warn' | 'neutral';

export interface RuntimeRowView {
  badge: { tone: RuntimeBadgeTone; label: string };
  /** The text of the Install / Update button; absent when the row offers no install. */
  action?: string;
}

/**
 * One download event of the image / video engine, as the Overview row shows
 * it. The engine can be two downloads in a row (and a third when the install
 * moves to the Vulkan build), so the row follows the same rules as the engine
 * chip: one bar across the parts, ended only after the last one.
 */
export function stepEngineTableInstall(
  prev: EngineInstallStatus | null,
  event: EngineDownloadSnapshot,
  { status, pending }: EngineTableOptions,
): EngineTableStep {
  const buildBytes = status?.builds?.find((b) => b.id === event.metadata?.build)?.downloadBytes;
  const step = stepEngineInstall(prev, event, { buildBytes, keepUntilResolved: pending });

  const out: EngineTableStep = {
    install: step.install,
    progress: step.install ? { percent: step.install.progress, label: describeEngineInstall(step.install) } : null,
    refresh: step.install === null,
  };
  if (step.error) out.error = step.error;
  return out;
}

/**
 * The badge and the install button of a runtime row. An engine from an older
 * release counts as not installed in main; the row words it as an update, as
 * the engine chip does.
 */
export function runtimeRowView(
  runtime: Pick<SystemRuntimeIpc, 'id' | 'installed' | 'downloadLabel'>,
  installing: boolean,
  engine?: EngineRowStatus | null,
): RuntimeRowView {
  if (installing) return { badge: { tone: 'accent', label: 'Installing' } };
  if (runtime.installed) return { badge: { tone: 'success', label: 'Installed' } };

  const engineRow =
    runtime.id === 'sd-cli' && engine ? engineRowState({ loading: false, installing: false, status: engine }) : null;
  const update = engineRow?.state === 'update-available';
  const verb = update ? (engineRow?.actionLabel ?? 'Update') : 'Install';

  return {
    badge: update ? { tone: 'warn', label: 'Update available' } : { tone: 'neutral', label: 'Not installed' },
    action: runtime.downloadLabel ? `${verb} · ${runtime.downloadLabel}` : verb,
  };
}
