import { useId, useState } from 'react';
import { TriangleAlert } from 'lucide-react';

interface Props {
  shotId: string;
  shotName: string;
  reason: string;
}

/**
 * The warning on a shot's card when export will refuse the shot: a button, so
 * the keyboard reaches it, that shows the reason under it. A screen reader
 * hears the reason with the button, opened or not.
 */
export function ShotExportWarning({ shotId, shotName, reason }: Props) {
  const [open, setOpen] = useState(false);
  const reasonId = useId();
  return (
    <div className="mt-[2px] min-w-0" onDoubleClick={(e) => e.stopPropagation()} data-shot-export-warning={shotId}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-label={`Can't export: ${shotName}`}
        aria-describedby={reasonId}
        title={reason}
        className="flex items-center gap-1 max-w-full rounded-[4px] focus-visible:-outline-offset-2 text-[9px] leading-tight text-accent-amber hover:underline"
      >
        <TriangleAlert size={10} strokeWidth={2} className="shrink-0" aria-hidden="true" />
        <span className="truncate">Can't export</span>
      </button>
      <p id={reasonId} className={open ? 'mt-[2px] text-[9px] leading-snug text-text-secondary break-words' : 'sr-only'}>
        {reason}
      </p>
    </div>
  );
}
