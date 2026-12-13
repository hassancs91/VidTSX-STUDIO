import { useCallback, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { tagKey } from '@shared/studio/project-tags';
import { useDismiss } from '../hooks/useDismiss';
import type { TagCount } from '../services/project-filter';
import { LOOK } from './prism-look';

interface Props {
  options: readonly TagCount[];
  picked: readonly string[];
  onChange: (tags: string[]) => void;
}

/** Pick one or more tags; a project must have all of them. */
export function TagFilter({ options, picked, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const dismiss = useCallback((how: 'escape' | 'outside') => {
    setOpen(false);
    if (how === 'escape') buttonRef.current?.focus();
  }, []);
  useDismiss(open, rootRef, dismiss);

  const isPicked = (tag: string) => picked.some((p) => tagKey(p) === tagKey(tag));
  const toggle = (tag: string) =>
    onChange(isPicked(tag) ? picked.filter((p) => tagKey(p) !== tagKey(tag)) : [...picked, tag]);

  return (
    <div ref={rootRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="dialog"
        aria-expanded={open}
        data-tag-filter
        className={`flex items-center gap-1.5 h-[26px] pl-2 pr-1.5 text-[11px] ${LOOK.field}`}
      >
        {picked.length === 0 ? 'Tags' : `Tags (${picked.length})`}
        <ChevronDown size={12} strokeWidth={1.5} className="text-text-muted" aria-hidden />
      </button>
      {open && (
        <div
          role="dialog"
          aria-label="Filter by tag"
          className={`absolute left-0 top-full mt-1 z-40 w-[220px] max-h-[280px] overflow-y-auto p-1 ${LOOK.float}`}
        >
          {options.length === 0 ? (
            <div className="px-2 py-1.5 text-[11px] text-text-muted">No tags yet. Add one from a project's card.</div>
          ) : (
            options.map(({ tag, count }) => (
              <label key={tagKey(tag)} className="flex items-center gap-2 px-2 h-[26px] rounded-[6px] text-[11px] text-text-secondary hover:bg-app-hover cursor-pointer">
                <input type="checkbox" checked={isPicked(tag)} onChange={() => toggle(tag)} className="accent-accent shrink-0" />
                <span dir="auto" className="flex-1 min-w-0 truncate">
                  {tag}
                </span>
                <span className="text-[10px] font-mono text-text-muted">{count}</span>
              </label>
            ))
          )}
        </div>
      )}
    </div>
  );
}
