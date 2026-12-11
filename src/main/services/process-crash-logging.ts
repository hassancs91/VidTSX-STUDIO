import { app } from 'electron';
import { logEngine } from '../../logging/log-engine';

/**
 * Logs every Electron process that dies on its own (renderer, GPU, utility
 * workers). GlitchTip cannot read native minidumps, so these log lines are how a
 * hard crash gets noticed: errors reach the crash-report gate like any other
 * error (consent + scrubbing in crash-reporting.ts), warnings become breadcrumbs,
 * and both land in the local log file whatever the consent.
 */

const log = logEngine.createLogger('ProcessCrash');

/** What we know about a process that went away. */
export interface ProcessGoneInfo {
  /** 'renderer', or Electron's child type ('GPU', 'Utility', ...). */
  kind: string;
  reason: string;
  exitCode: number;
  /** Utility processes: the serviceName given at fork, or Electron's name. */
  name?: string;
}

export interface ProcessGoneReport {
  level: 'error' | 'warn';
  message: string;
  context: Record<string, unknown>;
}

// A process that broke by itself: always worth a report.
const ERROR_REASONS = new Set(['crashed', 'oom', 'launch-failed', 'integrity-failure', 'abnormal-exit']);

/**
 * Decide how a process exit is logged. `clean-exit` is not logged at all;
 * `killed` (the app stopping a worker, or the user in Task Manager) and
 * `memory-eviction` are warnings; any reason Electron adds later is a warning
 * too, so an unknown value is never dropped and never pages anyone.
 */
export function classifyProcessGone(info: ProcessGoneInfo): ProcessGoneReport | null {
  if (info.reason === 'clean-exit') return null;
  const label = info.name ? `${info.kind} process '${info.name}'` : `${info.kind} process`;
  return {
    level: ERROR_REASONS.has(info.reason) ? 'error' : 'warn',
    message: `${label} exited: ${info.reason} (code ${info.exitCode})`,
    context: { processKind: info.kind, processName: info.name, reason: info.reason, exitCode: info.exitCode },
  };
}

function report(read: () => ProcessGoneInfo): void {
  try {
    const entry = classifyProcessGone(read());
    if (!entry) return;
    if (entry.level === 'error') log.error(entry.message, undefined, entry.context);
    else log.warn(entry.message, entry.context);
  } catch {
    // Logging a crash must never cause another one.
  }
}

/** The two `app` events this module listens to (an EventEmitter in tests). */
export interface ProcessGoneSource {
  on(event: 'render-process-gone', listener: (e: unknown, contents: unknown, details: Electron.RenderProcessGoneDetails) => void): unknown;
  on(event: 'child-process-gone', listener: (e: unknown, details: Electron.Details) => void): unknown;
}

/** Start listening. Safe to call before app 'ready'; call once per process. */
export function registerProcessCrashLogging(source: ProcessGoneSource = app): void {
  source.on('render-process-gone', (_e, _contents, details) => {
    report(() => ({ kind: 'renderer', reason: details.reason, exitCode: details.exitCode }));
  });
  source.on('child-process-gone', (_e, details) => {
    report(() => ({ kind: details.type, reason: details.reason, exitCode: details.exitCode, name: details.serviceName || details.name }));
  });
}
