import type { RefusedShot } from '../services/refused-shots';

/** The Export dialog's list of shots on the timeline that export will refuse.
 *  Focusable, because a long list scrolls. */
export function ExportRefusedShots({ shots }: { shots: readonly RefusedShot[] }) {
  if (shots.length === 0) return null;
  const heading = shots.length === 1 ? 'This shot stops the export' : `These ${shots.length} shots stop the export`;
  return (
    <section
      aria-label={heading}
      tabIndex={0}
      className="max-h-[140px] overflow-y-auto rounded-[8px] bg-accent-amber/10 px-2 py-1.5 text-[11px] leading-snug"
      data-export-refused={shots.length}
    >
      <div className="font-semibold text-accent-amber">{heading}</div>
      <ul className="mt-1 flex flex-col gap-1">
        {shots.map((shot) => (
          <li key={shot.id} className="text-text-secondary break-words">
            <span className="text-text-primary">{shot.name}:</span> {shot.reason}
          </li>
        ))}
      </ul>
    </section>
  );
}
