import type { RenderQueueJob } from '@shared/ipc/types';

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-3 text-[11px]">
      <span className="w-20 shrink-0 text-text-dim">{label}</span>
      <span className="min-w-0 break-all text-text-secondary">{children}</span>
    </div>
  );
}

function took(job: RenderQueueJob): string | null {
  if (!job.startedAt || !job.completedAt) return null;
  const s = Math.max(0, Math.round((job.completedAt - job.startedAt) / 1000));
  return s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${s % 60} s`;
}

/** The expanded panel of a command job's row (T36): the command, its folder,
 *  the file it made and the time taken, or the end of its log on failure. */
export function CommandJobDetails({ job }: { job: RenderQueueJob }) {
  const time = took(job);
  return (
    <div className="px-3 pb-3 pt-1 flex flex-col gap-1.5" style={{ marginLeft: 76 }} data-command-details>
      <Row label="Command"><span className="font-mono">{job.fileName}</span></Row>
      <Row label="Folder">{job.filePath}</Row>
      {job.status === 'done' && job.outputPath !== job.filePath && <Row label="Output">{job.outputPath}</Row>}
      {time && <Row label="Took">{time}</Row>}
      {job.status === 'error' && job.message ? (
        <pre className="mt-1 max-h-60 overflow-auto rounded-[8px] border border-border bg-app-base p-2 font-mono text-[10px] text-text-secondary whitespace-pre-wrap" aria-label="The last lines of the log">
          {job.message}
        </pre>
      ) : (
        job.message && <Row label="Note">{job.message}</Row>
      )}
    </div>
  );
}
