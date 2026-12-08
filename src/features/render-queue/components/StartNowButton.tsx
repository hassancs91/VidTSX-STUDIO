import { Button } from '@shared/components';
import type { RenderQueueJob } from '@shared/ipc/types';
import { canStartNow } from '@shared/render-start-now';
import { useRenderQueueContext } from '../contexts/RenderQueueContext';

// Start now (T19, D6) on a waiting job: it begins at once, over the limit and
// even on a paused queue. Not offered for a job waiting for approval. Main
// decides; a refusal (e.g. a nearly full drive) shows as the queue's notice.

interface StartNowButtonProps {
  job: RenderQueueJob;
}

export function StartNowButton({ job }: StartNowButtonProps) {
  const { startJobNow } = useRenderQueueContext();
  if (!canStartNow(job)) return null;
  return (
    <Button
      variant="secondary"
      onClick={() => void startJobNow(job.id)}
      title="Start this render now, beside the ones running, even if the queue is paused"
      aria-label={`Start now: ${job.fileName}`}
      data-queue-start-now
    >
      Start now
    </Button>
  );
}
