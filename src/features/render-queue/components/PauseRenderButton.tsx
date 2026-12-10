import { Button } from '@shared/components';
import type { RenderQueueJob } from '@shared/ipc/types';
import { laneOfKind } from '@shared/render-job-lane';
import { useRenderQueueContext } from '../contexts/RenderQueueContext';

// Pause / Resume on a running render (T20). A paused render uses no CPU and
// keeps its progress; Resume goes on from the same frame. Stills (one frame)
// are not offered it. Main decides; a refusal shows as the queue's notice.

interface PauseRenderButtonProps {
  job: RenderQueueJob;
}

export function PauseRenderButton({ job }: PauseRenderButtonProps) {
  const { pauseJob, resumeJob } = useRenderQueueContext();
  if (job.status !== 'rendering' || laneOfKind(job.kind) !== 'heavy') return null;
  if (job.runPaused) {
    return (
      <Button
        variant="secondary"
        onClick={() => void resumeJob(job.id)}
        title="Go on rendering from the frame where it stopped"
        aria-label={`Resume ${job.fileName}`}
        data-queue-resume-job
      >
        Resume
      </Button>
    );
  }
  return (
    <Button
      variant="secondary"
      onClick={() => void pauseJob(job.id)}
      title="Pause this render: it stops using the CPU and keeps its progress"
      aria-label={`Pause ${job.fileName}`}
      data-queue-pause-job
    >
      Pause
    </Button>
  );
}
