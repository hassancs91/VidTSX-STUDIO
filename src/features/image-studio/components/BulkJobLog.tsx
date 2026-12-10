import { useState } from 'react';
import type { BulkJob } from '../hooks/useBulkGeneration';

interface BulkJobLogProps {
  jobs: BulkJob[];
}

/**
 * One line per Bulk prompt. A failed prompt shows its reason under the line
 * (short; the whole text on hover, or click to expand it).
 */
export function BulkJobLog({ jobs }: BulkJobLogProps) {
  const [expandedId, setExpandedId] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-0.5 max-h-[160px] overflow-auto pr-1">
      {jobs.map((job, i) => {
        const expanded = expandedId === job.id;
        return (
          <div key={job.id} className="text-[10px]">
            <div className="flex items-center gap-1">
              <span className="text-text-dim w-4 shrink-0">{i + 1}:</span>
              <span className={`truncate flex-1 ${job.status === 'error' ? 'text-accent-red' : job.status === 'done' ? 'text-accent-green' : 'text-text-muted'}`}>
                {job.prompt.slice(0, 30)}{job.prompt.length > 30 ? '...' : ''}
              </span>
              <span className="shrink-0" title={job.status === 'error' ? job.error?.full : undefined}>
                {job.status === 'pending' && '○'}
                {job.status === 'generating' && <span className="text-accent-amber">◐</span>}
                {job.status === 'done' && `✓ ${job.images.length}`}
                {job.status === 'error' && '✗'}
              </span>
            </div>
            {job.status === 'error' && job.error && (
              <button
                type="button"
                className={`ml-5 block w-[calc(100%-1.25rem)] text-left text-[10px] text-accent-red/90 hover:text-accent-red ${expanded ? 'whitespace-pre-wrap break-words' : 'truncate'}`}
                title={expanded ? 'Click to collapse' : job.error.full}
                aria-expanded={expanded}
                onClick={() => setExpandedId(expanded ? null : job.id)}
              >
                {expanded ? job.error.full : job.error.short}
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
