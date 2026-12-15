import { useMemo } from 'react';
import { Button, CopyDetailsButton } from '@shared/components';
import { EmptyState } from '@renderer/components/EmptyState';
import { useRenderQueue } from '../hooks/useRenderQueue';
import { RenderItem } from './RenderItem';

const PlayIcon = () => (
  <svg
    width={48}
    height={48}
    viewBox="0 0 48 48"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.5}
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M14 10V38L38 24L14 10Z" />
  </svg>
);

export function RenderScreen() {
  const {
    jobs, total, loadMore, cancelJob, retryJob, moveJob, setJobPriority, clearCompleted, openFile, openFolder,
    loadState, notice, dismissNotice, reload: reloadQueue, paused, setPaused,
  } = useRenderQueue();
  // Main's queue is the one record of what this screen lists (T97): a row
  // cleared by any caller (this button, the tray, the door) is gone here too.
  // Older finished renders stay in the Creator's Rendered tab (render history).
  const displayJobs = jobs;
  const hasClearableJobs = useMemo(
    () => displayJobs.some((j) => j.status === 'done' || j.status === 'error' || j.status === 'cancelled'),
    [displayJobs],
  );

  return (
    <div className="flex flex-col h-full">
      {/* Toolbar */}
      <div
        className="flex items-center justify-between h-[40px] px-3 bg-app-surface shrink-0"
        style={{ borderBottom: '0.5px solid var(--color-border)' }}
      >
        <span className="font-display text-[13px] font-medium tracking-[-0.01em] text-text-primary">
          Render queue
        </span>
        <div className="flex items-center gap-2">
          {/* Pause holds every job that has not started; running ones finish (T18). */}
          <Button variant="secondary" onClick={() => void setPaused(!paused)} data-queue-pause={paused ? 'paused' : 'running'}>
            {paused ? 'Resume queue' : 'Pause queue'}
          </Button>
          {hasClearableJobs && (
            <Button variant="secondary" onClick={clearCompleted}>
              Clear completed
            </Button>
          )}
        </div>
      </div>

      {paused && (
        <div
          role="status"
          data-queue-paused
          className="px-4 py-2 text-[12px] text-text-primary bg-app-surface"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          The queue is paused. Renders already running finish; nothing new starts until you resume.
        </div>
      )}

      {notice && (
        <div
          role="alert"
          data-queue-notice
          className="flex items-center justify-between gap-3 px-4 py-2 text-[12px] text-text-primary bg-app-surface"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          <span>{notice}</span>
          <div className="flex items-center gap-1.5 shrink-0">
            <CopyDetailsButton details={notice} />
            <Button variant="secondary" onClick={dismissNotice}>
              Dismiss
            </Button>
          </div>
        </div>
      )}

      {/* A re-read failed while rows are shown: they may be old (T115).
          Cleared by the next good read. */}
      {loadState === 'error' && displayJobs.length > 0 && (
        <div
          role="alert"
          data-queue-stale
          className="flex items-center justify-between gap-3 px-4 py-2 text-[12px] text-text-primary bg-app-surface"
          style={{ borderBottom: '0.5px solid var(--color-border)' }}
        >
          <span>The render queue could not be read. The list may be out of date.</span>
          <Button variant="secondary" onClick={reloadQueue}>
            Try again
          </Button>
        </div>
      )}

      {displayJobs.length === 0 ? (
        <div className="flex-1 flex items-center justify-center" data-queue-state={loadState === 'ready' ? 'empty' : loadState}>
          {loadState === 'loading' ? (
            <p role="status" className="text-[12px] text-text-secondary">Loading the render queue…</p>
          ) : loadState === 'error' ? (
            <div role="alert" className="flex flex-col items-center gap-2">
              <p className="text-[12px] text-text-primary">The render queue could not be read.</p>
              <Button variant="secondary" onClick={reloadQueue}>
                Try again
              </Button>
            </div>
          ) : (
            <EmptyState icon={<PlayIcon />} title="No renders yet" description="Open a file and click Render to start" />
          )}
        </div>
      ) : (
        <div className="flex-1 overflow-auto bg-app-base flex flex-col gap-2 px-4 py-3">
          {displayJobs.map((job) => (
            <RenderItem
              key={job.id}
              job={job}
              onCancel={cancelJob}
              onRetry={retryJob}
              onOpenFile={openFile}
              onOpenFolder={openFolder}
              onMove={(id, direction) => void moveJob(id, direction)}
              onPriority={(id, priority) => void setJobPriority(id, priority)}
            />
          ))}
          {/* Long lists load a page at a time (T17). */}
          {total > displayJobs.length && (
            <div className="flex justify-center py-1">
              <Button variant="secondary" onClick={loadMore} data-queue-more>
                Show more ({total - displayJobs.length} more)
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
