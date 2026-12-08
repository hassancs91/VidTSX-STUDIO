import { useState } from 'react';
import { Button } from '@shared/components';
import type { RenderQueueJob } from '@shared/ipc/types';

/** "Log" on a command job's row (T36): opens its full log, looked up by job
 *  id in main. Shown once the command has started. */
export function CommandLogButton({ job }: { job: RenderQueueJob }) {
  const [problem, setProblem] = useState<string | null>(null);
  if (job.kind !== 'command' || job.status === 'queued') return null;
  return (
    <>
      <Button
        variant="secondary"
        title={problem ?? 'Open the full log of this command'}
        aria-invalid={problem ? true : undefined}
        onClick={async () => {
          try {
            const res = await window.api.renderQueueOpenLog({ id: job.id });
            setProblem(res.success ? null : (res.error ?? 'Could not open the log.'));
          } catch {
            setProblem('Could not open the log.');
          }
        }}
        data-command-log
      >
        Log
      </Button>
      {problem && <span role="alert" className="sr-only">{problem}</span>}
    </>
  );
}
