// The Queue screen's words for where a job came from, why it waits, its
// priority (T17) and its lane (T15). Pure, so the rules are tested without the screen.

import type { RenderJobPriority, RenderQueueJob, RenderWaitReason } from '@shared/ipc/types';
import { laneOfKind } from '@shared/render-job-lane';
import { getFormatLabel } from './queue-manager';

const SOURCE_LABELS: Record<NonNullable<RenderQueueJob['source']>, string> = {
  'tsx-creator': 'TSX Creator',
  studio: 'Studio',
  flow: 'Flow',
  agent: 'Agent',
  outside: 'Outside',
};

/** The file format a row names: PNG for a still (its codec only names the
 *  video settings the submit carries), else the codec's container (T112). */
export function formatLabelOf(job: Pick<RenderQueueJob, 'kind' | 'codec'>): string {
  if (job.kind === 'command') return 'Command';
  return job.kind === 'still' ? 'PNG' : getFormatLabel(job.codec);
}

/** A command job's folder name (its row has no size to show, T36). */
export function commandFolderLabel(job: Pick<RenderQueueJob, 'filePath'>): string {
  return job.filePath.split(/[\\/]/).filter(Boolean).pop() ?? job.filePath;
}

/** "TSX Creator", "Studio", "Agent", "Flow: <the flow's name>" (T22), or
 *  "Outside: <the caller's name>". */
export function sourceLabel(job: Pick<RenderQueueJob, 'source' | 'callerName' | 'exportEngine'>): string {
  const source = job.source ?? (job.exportEngine ? 'studio' : 'tsx-creator');
  const label = SOURCE_LABELS[source] ?? 'TSX Creator';
  const name = job.callerName?.trim();
  return (source === 'outside' || source === 'flow') && name ? `${label}: ${name}` : label;
}

const WAIT_LABELS: Record<RenderWaitReason, string> = {
  limit: 'Waiting for a free place (renders at once)',
  paused: 'Waiting: the queue is paused',
  disk: 'Waiting for disk space: the output drive is nearly full',
  approval: 'Waiting for your approval',
};

/** The row's wait line; a nearly full drive is named (T16). */
export function waitReasonLabel(reason: RenderWaitReason | undefined, drive?: string): string | null {
  if (reason === 'disk' && drive) return `Waiting for disk space: drive ${drive} is nearly full`;
  return reason ? WAIT_LABELS[reason] : null;
}

export const PRIORITY_OPTIONS: ReadonlyArray<{ value: RenderJobPriority; label: string }> = [
  { value: 2, label: 'High' },
  { value: 1, label: 'Normal' },
  { value: 0, label: 'Low' },
];

export function priorityOf(job: Pick<RenderQueueJob, 'priority'>): RenderJobPriority {
  return job.priority === 0 || job.priority === 2 ? job.priority : 1;
}

/** "Light" for a still or a builder probe (its own lane), else "Heavy" (T15). */
export function laneLabel(job: Pick<RenderQueueJob, 'kind'>): 'Light' | 'Heavy' {
  return laneOfKind(job.kind) === 'light' ? 'Light' : 'Heavy';
}
