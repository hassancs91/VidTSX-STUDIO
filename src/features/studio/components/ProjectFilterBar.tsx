import { Search } from 'lucide-react';
import { Select } from '@shared/components/Select';
import { TextInput } from '@shared/components/TextInput';
import type { ProjectFormat, ProjectQuery, ProjectSort, TagCount } from '../services/project-filter';
import { TagFilter } from './TagFilter';
import { LOOK } from './prism-look';

interface Named {
  id: string;
  name: string;
}

interface Props {
  query: ProjectQuery;
  sort: ProjectSort;
  tags: readonly TagCount[];
  brands: readonly Named[];
  presets: readonly Named[];
  /** Something is filtered: offer to clear it, and say how many are left. */
  filtering: boolean;
  shown: number;
  total: number;
  onQuery: (change: Partial<ProjectQuery>) => void;
  onSort: (sort: ProjectSort) => void;
  onClear: () => void;
}

// A list's value is text: "" any, "none" without one, "id:…" that one.
const toValue = (id: string | null | undefined) => (id === undefined ? '' : id === null ? 'none' : `id:${id}`);
const fromValue = (value: string) => (value === '' ? undefined : value === 'none' ? null : value.slice(3));

const FORMATS: { value: '' | ProjectFormat; label: string }[] = [
  { value: '', label: 'Any format' },
  { value: 'landscape', label: 'Landscape' },
  { value: 'portrait', label: 'Portrait' },
  { value: 'square', label: 'Square' },
];
const SORTS: { value: ProjectSort; label: string }[] = [
  { value: 'updated', label: 'Last changed' },
  { value: 'name', label: 'Name' },
  { value: 'created', label: 'Created' },
];

/** Search, filters and sort above the project grid. */
export function ProjectFilterBar({ query, sort, tags, brands, presets, filtering, shown, total, onQuery, onSort, onClear }: Props) {
  return (
    <div
      role="search"
      aria-label="Find projects"
      data-project-filters
      className="flex flex-wrap items-center gap-2 px-3 py-1.5 bg-app-surface shrink-0"
      style={{ borderBottom: '0.5px solid var(--color-border)' }}
    >
      <div className="relative w-[220px]">
        <Search size={12} strokeWidth={1.5} className="absolute left-[8px] top-1/2 -translate-y-1/2 text-text-muted pointer-events-none" aria-hidden />
        <TextInput
          type="search"
          aria-label="Search projects"
          placeholder="Search name or tag"
          value={query.text}
          onChange={(event) => onQuery({ text: event.target.value })}
          className="w-full !pl-[26px]"
        />
      </div>
      <TagFilter options={tags} picked={query.tags} onChange={(picked) => onQuery({ tags: picked })} />
      <Select
        label="Brand"
        className="max-w-[170px]"
        value={toValue(query.brandId)}
        onChange={(value) => onQuery({ brandId: fromValue(value) })}
        options={[{ value: '', label: 'Any brand' }, { value: 'none', label: 'No brand' }, ...brands.map((b) => ({ value: toValue(b.id), label: b.name }))]}
      />
      <Select
        label="Preset"
        className="max-w-[170px]"
        value={toValue(query.presetId)}
        onChange={(value) => onQuery({ presetId: fromValue(value) })}
        options={[{ value: '', label: 'Any preset' }, { value: 'none', label: 'No preset' }, ...presets.map((p) => ({ value: toValue(p.id), label: p.name }))]}
      />
      <Select
        label="Format"
        value={query.format ?? ''}
        onChange={(value) => onQuery({ format: value === '' ? undefined : (value as ProjectFormat) })}
        options={FORMATS}
      />
      <button
        type="button"
        role="switch"
        aria-checked={query.hideDone === true}
        aria-label="Hide done"
        data-hide-done
        onClick={() => onQuery({ hideDone: !query.hideDone })}
        className={`flex items-center gap-1.5 h-[26px] px-2 rounded-[7px] border text-[11px] transition-colors ${
          query.hideDone
            ? 'border-accent bg-accent/15 text-text-primary'
            : 'border-border bg-app-deep text-text-secondary hover:border-border-hover hover:text-text-primary'
        }`}
      >
        <span
          aria-hidden
          className={`inline-block w-[22px] h-[12px] rounded-full relative transition-colors ${
            query.hideDone ? 'bg-accent' : 'bg-border-hover'
          }`}
        >
          <span
            className={`absolute top-[2px] w-[8px] h-[8px] rounded-full transition-all ${
              query.hideDone ? 'left-[12px] bg-on-accent' : 'left-[2px] bg-text-muted'
            }`}
          />
        </span>
        <span>Hide done</span>
      </button>
      <span role="status" className="text-[11px] text-text-muted">
        {filtering ? `${shown} of ${total}` : ''}
      </span>
      {filtering && (
        <button type="button" onClick={onClear} className={`text-[11px] ${LOOK.link}`}>
          Clear filters
        </button>
      )}
      <div className="flex-1" />
      <Select label="Sort by" value={sort} onChange={(value) => onSort(value as ProjectSort)} options={SORTS} />
    </div>
  );
}
