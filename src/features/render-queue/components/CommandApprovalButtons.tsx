import { Button } from '@shared/components';
import type { RenderQueueJob } from '@shared/ipc/types';
import { useCommandApprovalActions } from '../hooks/useCommandApprovalActions';

/** A Queue row waiting for approval (T37): Approve / Don't run, the same
 *  answers as the app-wide prompt. Main checks the job is still waiting. */
export function CommandApprovalButtons({ job }: { job: RenderQueueJob }) {
  const { busy, error, approve, deny } = useCommandApprovalActions();
  if (job.status !== 'queued' || job.waitReason !== 'approval') return null;
  return (
    <>
      {error && (
        <span className="max-w-[140px] truncate text-[10px] text-accent-red" role="alert" title={error}>
          {error}
        </span>
      )}
      <Button variant="secondary" disabled={busy} onClick={() => void deny(job.id)} aria-label={`Don't run ${job.fileName}`} data-queue-deny>
        Don&apos;t run
      </Button>
      <Button variant="primary" disabled={busy} onClick={() => void approve(job.id)} aria-label={`Approve ${job.fileName}`} data-queue-approve>
        Approve
      </Button>
    </>
  );
}
