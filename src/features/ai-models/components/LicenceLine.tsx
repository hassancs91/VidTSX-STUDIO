import { StatusBadge } from '@shared/components';
import type { ModelLicence } from '@shared/model-library/licence';
import { licenceLineView } from '../services/licence-line';
import { secondLicenceViews, type LicenceView } from '../services/second-licences';

interface LicenceLineProps {
  /** Absent on a custom / imported model: the line is not rendered. */
  licence?: ModelLicence;
  /** The licences the entry brings beside its own (a voice's eSpeak NG data): "+ <name>" after the own one. */
  companions?: ModelLicence[];
  /** Opens the licence page in the browser; without it the name is plain text. */
  onOpenExternal?: (url: string) => void;
}

interface LicenceNameProps {
  view: LicenceView;
  onOpenExternal?: (url: string) => void;
}

/** One licence of the line: its name (a link when it can open) and its level mark. */
function LicenceName({ view, onOpenExternal }: LicenceNameProps) {
  return (
    <>
      {onOpenExternal ? (
        <button
          type="button"
          onClick={() => onOpenExternal(view.url)}
          className="shrink-0 text-accent-light hover:underline"
          title={view.url}
        >
          {view.name}
        </button>
      ) : (
        <span className="shrink-0 text-text-muted" title={view.url}>
          {view.name}
        </span>
      )}
      {view.mark && (
        <StatusBadge tone={view.mark.tone} title={view.mark.title}>
          {view.mark.label}
        </StatusBadge>
      )}
    </>
  );
}

/**
 * The licence line of a model card or an installed row (plan L2): the name as
 * a link to the licence page, a level mark for conditional and non-commercial
 * licences, a second licence the entry brings ("+ <name>"), and the note of
 * the entry's own licence.
 */
export function LicenceLine({ licence, companions, onOpenExternal }: LicenceLineProps) {
  const view = licenceLineView(licence);
  if (!view) return null;
  const seconds = secondLicenceViews(licence, companions);

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[9px] text-text-dim" data-model-licence={view.id}>
      <span className="shrink-0">Licence</span>
      <LicenceName view={view} onOpenExternal={onOpenExternal} />
      {seconds.map((second) => (
        <span
          key={second.id}
          className="flex shrink-0 items-center gap-1.5"
          data-model-second-licence={second.id}
        >
          <span>+</span>
          <LicenceName view={second} onOpenExternal={onOpenExternal} />
        </span>
      ))}
      {view.note && (
        <span className="truncate" title={view.note}>
          {view.note}
        </span>
      )}
    </div>
  );
}
