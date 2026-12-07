import type { RenderJobPriority, RenderQueueJob } from '@shared/ipc/types';
import { PRIORITY_OPTIONS, priorityOf } from '../services/job-labels';

// A waiting row's order controls (T17): its priority, and move up / down
// inside that priority. Main decides what a move does; at the top of a level
// "up" simply changes nothing.

interface QueueOrderControlsProps {
  job: RenderQueueJob;
  onMove: (id: string, direction: 'up' | 'down') => void;
  onPriority: (id: string, priority: RenderJobPriority) => void;
}

const Arrow = ({ up }: { up: boolean }) => (
  <svg width={10} height={10} viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d={up ? 'M2 6.5L5 3.5L8 6.5' : 'M2 3.5L5 6.5L8 3.5'} />
  </svg>
);

const arrowClass =
  'w-6 h-6 flex items-center justify-center rounded-[6px] text-text-dim hover:text-text-primary hover:bg-app-hover transition-colors';

export function QueueOrderControls({ job, onMove, onPriority }: QueueOrderControlsProps) {
  return (
    <div className="flex items-center gap-1 shrink-0" data-queue-order>
      <label className="sr-only" htmlFor={`priority-${job.id}`}>
        Priority for {job.fileName}
      </label>
      <select
        id={`priority-${job.id}`}
        value={priorityOf(job)}
        onChange={(e) => onPriority(job.id, Number(e.target.value) as RenderJobPriority)}
        className="bg-app-base rounded-[6px] px-1.5 py-[3px] text-[11px] text-text-secondary hover:text-text-primary cursor-pointer"
        style={{ border: '0.5px solid var(--color-border-hover)' }}
        data-queue-priority
      >
        {PRIORITY_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <button type="button" className={arrowClass} onClick={() => onMove(job.id, 'up')} aria-label={`Move ${job.fileName} up`} title="Move up" data-queue-move="up">
        <Arrow up />
      </button>
      <button type="button" className={arrowClass} onClick={() => onMove(job.id, 'down')} aria-label={`Move ${job.fileName} down`} title="Move down" data-queue-move="down">
        <Arrow up={false} />
      </button>
    </div>
  );
}
