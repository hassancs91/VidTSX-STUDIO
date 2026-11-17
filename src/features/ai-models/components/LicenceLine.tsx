import { StatusBadge } from '@shared/components';
import type { ModelLicence } from '@shared/model-library/licence';
import { licenceLineView } from '../services/licence-line';

interface LicenceLineProps {
  /** Absent on a custom / imported model: the line is not rendered. */
  licence?: ModelLicence;
  /** Opens the licence page in the browser; without it the name is plain text. */
  onOpenExternal?: (url: string) => void;
}

/**
 * The licence line of a model card or an installed row (plan L2): the name as
 * a link to the licence page, a level mark for conditional and non-commercial
 * licences, and the licence's note.
 */
export function LicenceLine({ licence, onOpenExternal }: LicenceLineProps) {
  const view = licenceLineView(licence);
  if (!view) return null;

  return (
    <div className="flex min-w-0 items-center gap-1.5 text-[9px] text-text-dim" data-model-licence={view.id}>
      <span className="shrink-0">Licence</span>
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
      {view.note && (
        <span className="truncate" title={view.note}>
          {view.note}
        </span>
      )}
    </div>
  );
}
