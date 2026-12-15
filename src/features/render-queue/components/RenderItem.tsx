import { useState } from 'react';
import { Button, CopyDetailsButton } from '@shared/components';
import type { RenderJobPriority, RenderQueueJob } from '@shared/ipc/types';
import { RenderProgress } from './RenderProgress';
import { QueueOrderControls } from './QueueOrderControls';
import { StartNowButton } from './StartNowButton';
import { PauseRenderButton } from './PauseRenderButton';
import { commandFolderLabel, formatLabelOf, laneLabel, sourceLabel, waitReasonLabel } from '../services/job-labels';
import { CommandLogButton } from './CommandLogButton';
import { CommandJobDetails } from './CommandJobDetails';
import { CommandApprovalButtons } from './CommandApprovalButtons';
import { RenderItemDetails } from './RenderItemDetails';
import { SyncCheckPanel } from './SyncCheckPanel';
import { formatResolution, formatFileSize } from '../services/queue-manager';
import { isSyncCheckableJob } from '../services/sync-check';
import { isRetryable } from '../services/queue-retry';
import { isNonRetryableExportError } from '@shared/studio/export-entry-error';
import { clampPercent } from '@shared/render-percent';
import { useJobProgress } from '../contexts/RenderQueueContext';
import { useExportSyncCheck } from '../hooks/useExportSyncCheck';

interface RenderItemProps {
  job: RenderQueueJob;
  onCancel: (id: string) => void;
  onRetry: (id: string) => void;
  onOpenFile: (path: string) => void;
  onOpenFolder: (path: string) => void;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onPriority: (id: string, priority: RenderJobPriority) => void;
}

const PlayIcon = () => (
  <svg
    width={14}
    height={14}
    viewBox="0 0 14 14"
    fill="currentColor"
    stroke="none"
  >
    <path d="M4 2.5L11 7L4 11.5V2.5Z" />
  </svg>
);

const ChevronIcon = ({ expanded }: { expanded: boolean }) => (
  <svg
    width={12}
    height={12}
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
    style={{
      transform: expanded ? 'rotate(90deg)' : 'rotate(0deg)',
      transition: 'transform 0.15s ease',
    }}
  >
    <path d="M4 2.5L8 6L4 9.5" />
  </svg>
);

const InfoIcon = () => (
  <svg
    width={10}
    height={10}
    viewBox="0 0 12 12"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.3}
    strokeLinecap="round"
    className="shrink-0"
  >
    <circle cx="6" cy="6" r="5" />
    <path d="M6 5.5V8.5" />
    <circle cx="6" cy="3.6" r="0.4" fill="currentColor" />
  </svg>
);

const statusColors: Record<string, string> = {
  rendering: 'var(--color-accent)',
  queued: 'var(--color-text-muted)',
  done: 'var(--color-accent-green)',
  error: 'var(--color-accent-red)',
  cancelled: 'var(--color-text-muted)',
};

export function RenderItem({ job, onCancel, onRetry, onOpenFile, onOpenFolder, onMove, onPriority }: RenderItemProps) {
  const [showError, setShowError] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const liveProgress = useJobProgress(job.status === 'rendering' ? job.id : undefined);
  const progress = liveProgress?.percent ?? job.progress;
  const syncCheck = useExportSyncCheck(job);

  // An engine's notice (docs/export-engines-plan.md D4) or a finishing step.
  // It can run to a sentence, so it rides in a pill beside the bar, not here.
  const note = job.status === 'rendering' ? liveProgress?.message : undefined;

  const getStatusText = () => {
    switch (job.status) {
      case 'rendering': {
        if (job.runPaused) return `Paused at ${clampPercent(progress)}%`;
        const phase = liveProgress?.phase;
        if (phase && phase !== 'rendering') {
          const label =
            phase === 'preparing' ? 'Preparing' :
            phase === 'extracting_audio' ? 'Extracting audio' :
            phase === 'bundling' ? 'Preparing' :
            phase === 'finishing' ? 'Finishing' :
            phase === 'verifying' ? 'Verifying' : 'Working';
          return `${label}… ${clampPercent(progress)}%`;
        }
        return `${clampPercent(progress)}%`;
      }
      case 'queued':
        return 'Queued';
      case 'done':
        return 'Done';
      case 'error':
        return 'Error';
      case 'cancelled':
        return 'Cancelled';
      default:
        return '';
    }
  };

  const formatLabel = formatLabelOf(job);
  const scale = job.scale ?? 1;
  // A command job has no size of its own: its row names its folder (T36).
  const resolutionLabel = job.kind === 'command' ? commandFolderLabel(job) : formatResolution(Math.round(job.width * scale), Math.round(job.height * scale));

  return (
    <div
      className="flex flex-col shrink-0 rounded-[12px] border bg-app-surface"
      style={{ borderColor: 'var(--color-border)' }}
      data-render-job={job.id}
      data-render-status={job.status}
      data-render-paused={job.runPaused ? 'true' : undefined}
    >
      {/* Below lg: two lines, notice/bar/status/actions under the name (T110) */}
      <div className="flex flex-wrap lg:flex-nowrap items-center gap-x-3 gap-y-1.5 px-3 py-2.5">
        {/* Expand toggle */}
        <button
          onClick={() => setExpanded((v) => !v)}
          aria-expanded={expanded}
          aria-label={expanded ? 'Hide details' : 'Show details'}
          className="w-5 h-5 flex items-center justify-center text-text-dim hover:text-text-secondary transition-colors shrink-0"
        >
          <ChevronIcon expanded={expanded} />
        </button>

        {/* Status icon */}
        <div
          className="w-8 h-8 rounded-[8px] flex items-center justify-center shrink-0"
          style={{ backgroundColor: statusColors[job.status] }}
        >
          <span className={job.status === 'queued' || job.status === 'cancelled' ? 'text-text-primary' : 'text-on-accent'}>
            <PlayIcon />
          </span>
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0">
          <div className="text-[12px] font-semibold text-text-primary truncate">
            {job.fileName}
          </div>
          <div className="flex flex-wrap items-center gap-x-2 font-mono text-[10px] text-text-muted [&>span]:whitespace-nowrap">
            <span data-render-source>{sourceLabel(job)}</span>
            <span className="text-text-ghost">/</span>
            <span data-render-lane title="Light jobs (stills) run beside the renders, with their own limit">{laneLabel(job)}</span>
            <span className="text-text-ghost">/</span>
            <span>{formatLabel}</span>
            <span className="text-text-ghost">/</span>
            <span>{resolutionLabel}</span>
            {job.exportSource === 'proxy' && (
              <>
                <span className="text-text-ghost">/</span>
                <span title="Read from the preview copies, not the originals" data-export-draft>
                  draft
                </span>
              </>
            )}
            {job.status === 'done' && job.fileSize && (
              <>
                <span className="text-text-ghost">/</span>
                <span>{formatFileSize(job.fileSize)}</span>
              </>
            )}
          </div>
          {job.status === 'queued' && waitReasonLabel(job.waitReason, job.waitDrive) && (
            <div className="text-[10px] text-text-secondary break-words" data-render-wait={job.waitReason}>
              {waitReasonLabel(job.waitReason, job.waitDrive)}
            </div>
          )}
          {job.status === 'error' && isNonRetryableExportError(job.error) && (
            <div className="text-[10px] text-accent-red break-words" data-render-no-retry>
              {job.error}
            </div>
          )}
        </div>

        {job.status === 'queued' && <QueueOrderControls job={job} onMove={onMove} onPriority={onPriority} />}

        <div className="flex items-center justify-end gap-3 basis-full min-w-0 lg:contents">
        {/* Engine notice — the full text on hover and in the details panel */}
        {note && (
          <span
            title={note}
            data-render-note
            className="flex items-center gap-1 min-w-0 max-w-[240px] px-2 py-[2px] rounded-full text-[10px] cursor-default"
            style={{ backgroundColor: 'color-mix(in srgb, var(--color-accent) 16%, transparent)', color: 'var(--color-accent-light)' }}
          >
            <InfoIcon />
            <span className="truncate">{note}</span>
          </span>
        )}

        {/* Progress */}
        <RenderProgress progress={progress} status={job.status} />

        {/* Status text */}
        <div
          className="min-w-16 text-[11px] text-right whitespace-nowrap"
          style={{ color: statusColors[job.status] }}
        >
          {getStatusText()}
        </div>

        {/* Actions — one fixed column (its widest state is three buttons, 194 px),
            so the bar and the status sit at the same x in every row state */}
        <div className="flex items-center justify-end gap-1.5 ml-2 min-w-[200px] shrink-0">
          {job.status === 'queued' && (job.waitReason === 'approval' ? <CommandApprovalButtons job={job} /> : <StartNowButton job={job} />)}
          <PauseRenderButton job={job} />
          {(job.status === 'rendering' || (job.status === 'queued' && job.waitReason !== 'approval')) && (
            <Button variant="secondary" onClick={() => onCancel(job.id)}>
              Cancel
            </Button>
          )}
          {job.status === 'done' && (
            <>
              <Button variant="secondary" onClick={() => onOpenFile(job.outputPath)}>
                Open
              </Button>
              <Button variant="secondary" onClick={() => onOpenFolder(job.outputPath)}>
                Folder
              </Button>
              {isSyncCheckableJob(job) && (
                <Button
                  variant="secondary"
                  onClick={() => void syncCheck.start()}
                  disabled={syncCheck.state.status === 'running'}
                  title="Check that sound and picture line up, against the first camera clip's file"
                  data-sync-check-button
                >
                  Check A/V
                </Button>
              )}
            </>
          )}
          <CommandLogButton job={job} />
          {isRetryable(job) && (
            <Button variant="secondary" onClick={() => onRetry(job.id)}>
              Retry
            </Button>
          )}
          {job.status === 'error' && (
            <>
              <button
                onClick={() => setShowError(!showError)}
                className="rounded-[8px] border-[0.5px] border-border-hover px-[10px] py-[4px] text-[11px] text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors"
              >
                {showError ? 'Hide' : 'Details'}
              </button>
            </>
          )}
        </div>
        </div>
      </div>

      {/* Error details */}
      {job.status === 'error' && showError && job.error && (
        <div
          className="px-3 pb-2.5 pt-0"
          style={{ marginLeft: 76 }}
        >
          <div
            className="flex items-start justify-between gap-2 text-[11px] text-accent-red whitespace-pre-line p-2 rounded-[8px] border border-accent-red/25"
            style={{ backgroundColor: 'color-mix(in srgb, var(--color-accent-red) 7%, transparent)' }}
          >
            <span className="min-w-0 break-words">{job.error}</span>
            <CopyDetailsButton details={`${job.fileName} (${job.compositionId}): ${job.error}`} />
          </div>
        </div>
      )}

      {/* "Check A/V" progress + verdict (T8) */}
      <SyncCheckPanel
        state={syncCheck.state}
        onCancel={() => void syncCheck.cancel()}
        onDismiss={syncCheck.dismiss}
        onOpenReport={onOpenFile}
      />

      {expanded && (job.kind === 'command' ? <CommandJobDetails job={job} /> : <RenderItemDetails job={job} />)}
    </div>
  );
}
