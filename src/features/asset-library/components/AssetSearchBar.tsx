import type { ReactNode } from 'react';
import { chipLabel, type CategoryFilter, type ChipFilter } from '../services/asset-search';

interface AssetSearchBarProps {
  query: string;
  onQuery: (value: string) => void;
  category: CategoryFilter;
  onCategory: (value: CategoryFilter) => void;
  /** The chip filter set from the details panel (E3) — shown as a removable pill. */
  chip: ChipFilter | null;
  onClearChip: () => void;
  /** Shown right after the input — the library search "Smart" marker (design §8.3). */
  adornment?: ReactNode;
  /** Enter — the query is settled (Smart + AI rerank asks at once, design §8.3). */
  onSubmit?: () => void;
}

const CHIPS: { value: CategoryFilter; label: string }[] = [
  { value: 'all', label: 'All' },
  { value: 'video', label: 'Video' },
  { value: 'audio', label: 'Audio' },
  { value: 'image', label: 'Image' },
  { value: 'other', label: 'Other' },
];

export function AssetSearchBar({ query, onQuery, category, onCategory, chip, onClearChip, adornment, onSubmit }: AssetSearchBarProps) {
  return (
    <div className="flex items-center gap-2">
      <input
        type="text"
        value={query}
        onChange={(e) => onQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onQuery('');
          if (e.key === 'Enter') onSubmit?.();
        }}
        placeholder="Search name, description or tag…"
        className="h-[28px] w-[240px] px-2 rounded-[8px] bg-app-deep text-text-primary placeholder:text-text-dim text-[12px] focus:outline-none focus:!border-accent"
        style={{ border: '0.5px solid var(--color-border-input)' }}
      />
      {adornment}
      <div className="flex items-center gap-1">
        {CHIPS.map((option) => (
          <button
            key={option.value}
            type="button"
            onClick={() => onCategory(option.value)}
            className={`px-2 py-1 rounded-[7px] border text-[11px] transition-colors ${
              category === option.value
                ? 'border-border-hover bg-app-active text-text-primary font-semibold'
                : 'border-border-input text-text-muted hover:bg-app-hover hover:text-text-secondary'
            }`}
          >
            {option.label}
          </button>
        ))}
      </div>
      {chip && (
        <button
          type="button"
          onClick={onClearChip}
          title="Clear this filter"
          data-chip-filter
          className="flex items-center gap-1 px-2 py-1 rounded-[7px] border border-border-hover text-[11px] bg-app-active text-text-primary font-semibold hover:bg-app-hover"
        >
          {chipLabel(chip)}
          <span aria-hidden>×</span>
        </button>
      )}
    </div>
  );
}
