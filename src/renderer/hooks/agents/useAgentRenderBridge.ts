// The agent stage's view of its renders in the app's one render queue.
//
// Since release 1.6 main submits an agent render and follows it to a filed
// `video` artifact (`services/agents/render-job-follow.ts`); the window only
// shows the live row and offers Cancel. The queue keeps one id per job for its
// whole life, so the job artifact's `jobId` names its row directly.

import { useCallback } from 'react';
import { useRenderQueue } from '@features/render-queue';
import type { AgentArtifact, AgentJobStatus } from '@shared/types/agents';

const SETTLED: readonly AgentJobStatus[] = ['completed', 'cancelled', 'failed'];

export function useAgentRenderBridge() {
  const { jobs, cancelJob } = useRenderQueue();

  /** Cancel from the stage; the Queue screen's own cancel goes the same way. */
  const cancel = useCallback(
    (jobId: string) => {
      void cancelJob(jobId);
    },
    [cancelJob],
  );

  /** Live progress for the job viewer, straight off the queue row. */
  const liveJob = useCallback(
    (artifact: AgentArtifact) => {
      if (artifact.kind !== 'job' || artifact.payload.job !== 'render') return null;
      // A settled job has no live row to show, and showing one would offer
      // Cancel for a render that is already over.
      if (artifact.payload.resultArtifactId || SETTLED.includes(artifact.payload.status)) return null;
      const row = jobs.find((j) => j.id === artifact.payload.jobId);
      return row && (row.status === 'queued' || row.status === 'rendering') ? row : null;
    },
    [jobs],
  );

  return { cancel, liveJob };
}
