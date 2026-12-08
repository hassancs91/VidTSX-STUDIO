// The tray icon's menu and tooltip as plain data (T24), built from the render
// queue's jobs and paused flag. Pure: the Electron glue turns it into a Menu.

import type { RenderQueueJob } from '../../../shared/ipc/types';

export type TrayAction = 'open' | 'pause' | 'resume' | 'quit';

export type TrayMenuEntry =
  | { kind: 'action'; id: TrayAction; label: string }
  | { kind: 'status'; label: string }
  | { kind: 'separator' };

export interface TrayModel {
  tooltip: string;
  entries: TrayMenuEntry[];
}

export interface QueueCounts {
  running: number;
  waiting: number;
  paused: boolean;
}

export function countQueue(jobs: Pick<RenderQueueJob, 'status'>[], paused: boolean): QueueCounts {
  let running = 0;
  let waiting = 0;
  for (const job of jobs) {
    if (job.status === 'rendering') running += 1;
    else if (job.status === 'queued') waiting += 1;
  }
  return { running, waiting, paused };
}

/** "1 rendering, 2 waiting", "Queue paused · 2 waiting", "Nothing rendering". */
export function queueStatusText(counts: QueueCounts): string {
  const parts: string[] = [];
  if (counts.running > 0) parts.push(`${counts.running} rendering`);
  if (counts.waiting > 0) parts.push(`${counts.waiting} waiting`);
  const busy = parts.length > 0 ? parts.join(', ') : 'Nothing rendering';
  return counts.paused ? `Queue paused · ${busy}` : busy;
}

export function buildTrayModel(counts: QueueCounts): TrayModel {
  const status = queueStatusText(counts);
  return {
    tooltip: `VidTSX Studio — ${status}`,
    entries: [
      { kind: 'action', id: 'open', label: 'Open VidTSX Studio' },
      { kind: 'separator' },
      { kind: 'status', label: status },
      counts.paused
        ? { kind: 'action', id: 'resume', label: 'Resume the queue' }
        : { kind: 'action', id: 'pause', label: 'Pause the queue' },
      { kind: 'separator' },
      { kind: 'action', id: 'quit', label: 'Quit VidTSX Studio' },
    ],
  };
}
