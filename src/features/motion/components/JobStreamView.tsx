import { useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import { useJobStream } from '../contexts/TsxJobsContext';

interface JobStreamViewProps {
  jobId: string;
  label?: string;
  /** Rendered until the first stream chunk arrives. */
  fallback?: ReactNode;
}

/** Auto-scrolling live view of a job's streamed LLM output. */
export function JobStreamView({ jobId, label, fallback }: JobStreamViewProps) {
  const text = useJobStream(jobId);
  const preRef = useRef<HTMLPreElement>(null);

  useEffect(() => {
    const el = preRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [text]);

  if (!text) return <>{fallback ?? null}</>;

  return (
    <div
      className="flex-1 min-h-0 flex flex-col m-2 rounded-[12px] overflow-hidden bg-app-deep"
      style={{ border: '0.5px solid var(--color-border)' }}
    >
      {label && (
        <div
          className="px-3 pt-2.5 font-mono text-[10px] uppercase tracking-[0.14em] text-text-dim shrink-0"
        >
          {label}
        </div>
      )}
      <pre
        ref={preRef}
        className="flex-1 min-h-0 overflow-auto px-3 pt-1.5 pb-2.5 text-[10px] leading-[1.55] text-text-secondary font-body whitespace-pre-wrap"
      >
        {text}
      </pre>
    </div>
  );
}
