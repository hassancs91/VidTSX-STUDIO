import { StatusBadge } from '@shared/components';
import type { ModelDownloadStatus } from '../../hooks/useImageLibrary';
import type { CatalogRowData } from '../../types';
import { DownloadCell } from '../DownloadCell';
import { FamilyBadge } from '../FamilyBadge';
import { ROW_BUTTON } from '../row-button';
import { FitBadge } from '../FitBadge';
import { FitRefusalNote } from '../FitRefusalNote';
import { LicenceLine } from '../LicenceLine';
import { sourcePageAsksFirst } from '../../services/licence-gate';
import { TierChip } from './TierChip';

/** The download actions every catalog list threads through to its rows. */
export interface CatalogRowActions {
  onDownload: (id: string) => void;
  onPause: (id: string) => void;
  onResume: (id: string) => void;
  onCancel: (id: string) => void;
  onOpenExternal?: (url: string) => void;
  /** "Get ↗" on a link-only entry (X94): the licence gate runs before the source page opens. */
  onOpenSource?: (id: string, url: string) => void;
}

interface CatalogModelRowProps extends CatalogRowActions {
  row: CatalogRowData;
  download?: ModelDownloadStatus;
}

/**
 * One uninstalled catalog entry on the Recommended and All lists: name ·
 * family · tier chip · Fits badge · Tested chip, the size under it, and
 * Download (or Get ↗ for link-only entries) on the right — a download in
 * flight replaces the actions with the shared progress cell.
 */
export function CatalogModelRow({ row, download, onDownload, onPause, onResume, onCancel, onOpenExternal, onOpenSource }: CatalogModelRowProps) {
  const sourceUrl = row.sourceUrl;
  // A link-only entry gets its file from that page, so its licence is asked first (X94).
  const openSource = (url: string) =>
    onOpenSource && sourcePageAsksFirst(row) ? onOpenSource(row.id, url) : onOpenExternal?.(url);
  // T81: a machine under a hard floor is not offered a download it can't run.
  const refused = Boolean(row.fit?.refused);
  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2 last:border-b-0" data-catalog-row={row.id}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[12px] text-text-secondary">{row.name}</span>
          <FamilyBadge family={row.family} />
          <TierChip tier={row.tier} />
          <FitBadge fit={row.fit} />
          {row.verifiedOn && (
            <StatusBadge tone="neutral" title={`Generated real output during the release pass of ${row.verifiedOn}`}>
              Tested
            </StatusBadge>
          )}
        </div>
        <div className="truncate text-[9px] text-text-dim">
          {row.sizeLabel}
          {row.hint ? ` · ${row.hint}` : ''}
        </div>
        <FitRefusalNote fit={row.fit} />
        <LicenceLine licence={row.licence} onOpenExternal={onOpenExternal} />
      </div>

      {download ? (
        <DownloadCell
          status={download}
          onPause={() => onPause(row.id)}
          onResume={() => onResume(row.id)}
          onCancel={() => onCancel(row.id)}
        />
      ) : refused ? null : (
        <div className="flex shrink-0 items-center gap-1.5">
          {sourceUrl && onOpenExternal && (
            <button
              type="button"
              onClick={() => openSource(sourceUrl)}
              data-catalog-get={row.hasDownload ? 'page' : 'link-only'}
              className={`h-[24px] px-2 text-[10px] ${row.hasDownload ? ROW_BUTTON.outline : ROW_BUTTON.main}`}
              title={row.hasDownload ? sourceUrl : 'Opens the model page — download the file there, then Import it'}
            >
              Get <span className="font-normal">↗</span>
            </button>
          )}
          {row.hasDownload && (
            <button
              type="button"
              onClick={() => onDownload(row.id)}
              className={`h-[24px] px-2 text-[10px] ${ROW_BUTTON.main}`}
            >
              Download
            </button>
          )}
        </div>
      )}
    </div>
  );
}
