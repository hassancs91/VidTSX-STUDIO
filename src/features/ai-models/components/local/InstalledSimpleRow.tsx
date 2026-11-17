import { useState, type ReactNode } from 'react';
import type { ModelLicence } from '@shared/model-library/licence';
import { FamilyBadge } from '../FamilyBadge';
import { LicenceLine } from '../LicenceLine';
import { ROW_BUTTON } from '../row-button';

interface InstalledSimpleRowProps {
  id: string;
  name: string;
  family: string;
  sizeLabel: string;
  /** The model's licence (plan L2), shown under the size line when the list carries one. */
  licence?: ModelLicence;
  onOpenExternal?: (url: string) => void;
  /** Extra chips after the family badge ("Default"). */
  badges?: ReactNode;
  onDelete: (id: string) => void;
}

/**
 * An installed row for categories with nothing to configure per model
 * (Audio's whisper sizes): name · family · size · Ready · Delete with an
 * inline confirm — the same shape as the image / video Installed rows.
 */
export function InstalledSimpleRow({ id, name, family, sizeLabel, licence, onOpenExternal, badges, onDelete }: InstalledSimpleRowProps) {
  const [confirming, setConfirming] = useState(false);

  return (
    <div className="flex items-center gap-2 border-b border-border px-3 py-2 last:border-b-0" data-installed-row={id}>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="truncate text-[12px] text-text-secondary">{name}</span>
          <FamilyBadge family={family} />
          {badges}
        </div>
        <div className="font-mono text-[9px] text-text-dim">{sizeLabel}</div>
        <LicenceLine licence={licence} onOpenExternal={onOpenExternal} />
      </div>
      <span className="whitespace-nowrap text-[10px] text-accent-green">Ready</span>
      {confirming ? (
        <button
          type="button"
          onClick={() => onDelete(id)}
          className={`h-[22px] px-1.5 text-[9px] ${ROW_BUTTON.confirmRemove}`}
          title="Deletes the file from disk"
        >
          Confirm delete
        </button>
      ) : (
        <button
          type="button"
          onClick={() => setConfirming(true)}
          onBlur={() => setConfirming(false)}
          className={`h-[22px] px-1.5 text-[9px] ${ROW_BUTTON.remove}`}
          title="Delete file from disk"
        >
          Delete
        </button>
      )}
    </div>
  );
}
