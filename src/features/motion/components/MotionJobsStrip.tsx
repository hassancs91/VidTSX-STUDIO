import type { TsxJobIpc, TsxJobStatus } from '../../../shared/ipc/types';
import { useTsxJobs, isJobActive, isJobFinished } from '../contexts/TsxJobsContext';
import { isEditJob, jobTitle } from '../services/creator-jobs';

const STATUS_LABELS: Record<TsxJobStatus, string> = {
  queued: 'Queued',
  planning: 'Planning',
  generating: 'Generating',
  verifying: 'Verifying',
  fixing: 'Validating',
  naming: 'Naming',
  saving: 'Saving',
  done: 'Done',
  error: 'Failed',
  cancelled: 'Cancelled',
};

const KIND_LABELS: Record<TsxJobIpc['kind'], string> = {
  build: 'Build',
};

function statusColor(status: TsxJobStatus): string {
  if (status === 'done') return 'var(--color-accent-green)';
  if (status === 'error') return 'var(--color-accent-red)';
  if (status === 'cancelled') return 'var(--color-text-dim)';
  if (status === 'queued') return 'var(--color-text-muted)';
  return 'var(--color-accent)';
}

interface MotionJobsStripProps {
  onOpenJob: (job: TsxJobIpc) => void;
  /** A running build's name was clicked: show it in the centre panel. */
  onWatchJob?: (job: TsxJobIpc) => void;
}

/**
 * Horizontal strip of generation jobs under the Creator toolbar. Each running
 * job shows its step + percent with a cancel button; finished jobs offer
 * click-to-open. Hidden when there are no jobs.
 */
export function MotionJobsStrip({ onOpenJob, onWatchJob }: MotionJobsStripProps) {
  const { jobs, activeJobs, maxConcurrent, setMaxConcurrent, cancelJob, clearCompleted } = useTsxJobs();

  if (jobs.length === 0) return null;

  const runningCount = activeJobs.filter((j) => j.status !== 'queued').length;
  const hasFinished = jobs.some(isJobFinished);
  // Newest first so fresh jobs appear at the left edge
  const ordered = [...jobs].sort((a, b) => b.createdAt - a.createdAt);

  return (
    <div
      className="flex items-center gap-2 px-3 py-1.5 bg-app-base shrink-0 overflow-x-auto"
      style={{ borderBottom: '0.5px solid var(--color-border)' }}
    >
      <span className="flex items-center gap-0.5 font-mono text-[10px] text-text-muted shrink-0" title="Running generations / parallel slots">
        {runningCount}/
        <select
          value={maxConcurrent}
          onChange={(e) => void setMaxConcurrent(Number(e.target.value))}
          className="bg-transparent font-mono text-[10px] text-text-muted hover:text-text-primary outline-none cursor-pointer"
          title="Max parallel generations"
        >
          {[1, 2, 3, 4].map((n) => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </span>
      {ordered.map((job) => (
        <div
          key={job.id}
          className="relative overflow-hidden flex items-center gap-2 pl-2 pr-1 py-1 rounded-[8px] bg-app-surface shrink-0 max-w-[240px]"
          style={{ border: '0.5px solid var(--color-border)' }}
        >
          {/* The job's progress, as a thin line along the chip's bottom edge. */}
          {isJobActive(job) && job.status !== 'queued' && (
            <span
              className="absolute left-0 bottom-0 h-[2px] bg-spectrum transition-[width] duration-500 pointer-events-none"
              style={{ width: `${job.progress.percent}%` }}
            />
          )}
          <span
            className="font-mono text-[9px] font-medium uppercase tracking-[0.08em] shrink-0"
            style={{ color: statusColor(job.status) }}
          >
            {job.kind === 'build' && isEditJob(job) ? 'Edit' : KIND_LABELS[job.kind]}
          </span>
          {onWatchJob && job.kind === 'build' && isJobActive(job) ? (
            <button
              onClick={() => onWatchJob(job)}
              className="text-[10px] text-text-primary truncate hover:underline cursor-pointer"
              title={`${job.prompt}\n\nShow this ${isEditJob(job) ? 'edit' : 'build'}`}
            >
              {jobTitle(job)}
            </button>
          ) : (
            <span className="text-[10px] text-text-primary truncate" title={job.prompt}>
              {jobTitle(job)}
            </span>
          )}
          <span className="text-[9px] text-text-muted shrink-0">
            {STATUS_LABELS[job.status]}
            {isJobActive(job) && job.status !== 'queued' ? ` ${job.progress.percent}%` : ''}
          </span>
          {isJobActive(job) ? (
            <button
              onClick={() => cancelJob(job.id)}
              className="shrink-0 w-4 h-4 flex items-center justify-center text-text-dim hover:text-text-primary cursor-pointer"
              title="Cancel"
            >
              <svg width={8} height={8} viewBox="0 0 8 8" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round">
                <path d="M1 1L7 7M7 1L1 7" />
              </svg>
            </button>
          ) : job.status === 'done' && job.versionPath ? (
            <button
              onClick={() => onOpenJob(job)}
              className="shrink-0 px-1 text-[9px] text-accent hover:underline cursor-pointer"
              title="Open result"
            >
              Open
            </button>
          ) : job.status === 'error' ? (
            <span className="shrink-0 w-4 h-4 flex items-center justify-center text-[10px]" title={job.error}>
              ⚠
            </span>
          ) : null}
        </div>
      ))}
      {hasFinished && (
        <button
          onClick={() => clearCompleted()}
          className="text-[9px] text-text-dim hover:text-text-primary shrink-0 ml-auto cursor-pointer"
          title="Clear finished jobs"
        >
          Clear
        </button>
      )}
    </div>
  );
}
