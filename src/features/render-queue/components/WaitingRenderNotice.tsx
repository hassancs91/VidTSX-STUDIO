import type { RenderQueueJob } from '@shared/ipc/types';
import { useRenderQueueContext } from '../contexts/RenderQueueContext';
import { waitReasonLabel } from '../services/job-labels';
import { StartNowButton } from './StartNowButton';

// For the screens that submit renders (Studio, TSX Creator; flows from T22):
// when one of this screen's renders is waiting in the queue, say why and offer
// Start now (T19), so a hurried user need not open the Queue screen.

interface WaitingRenderNoticeProps {
  /** Which queue rows belong to this screen (e.g. this project's exports). */
  match: (job: RenderQueueJob) => boolean;
}

export function WaitingRenderNotice({ match }: WaitingRenderNoticeProps) {
  const { jobs } = useRenderQueueContext();
  const waiting = jobs.filter((j) => j.status === 'queued' && match(j));
  if (waiting.length === 0) return null;
  const first = waiting[0];
  const reason = waitReasonLabel(first.waitReason, first.waitDrive) ?? 'Waiting in the render queue';
  return (
    <span className="flex items-center gap-1.5 min-w-0 max-w-full text-[10px] text-text-muted" role="status" data-waiting-render={first.id}>
      <span className="truncate min-w-0 max-w-[260px]" title={reason}>
        {waiting.length > 1 ? `${waiting.length} renders waiting. ${reason}` : reason}
      </span>
      <StartNowButton job={first} />
    </span>
  );
}
