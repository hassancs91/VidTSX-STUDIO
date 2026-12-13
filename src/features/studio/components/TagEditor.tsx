import { useId, useRef, useState } from 'react';
import { Plus, X } from 'lucide-react';
import { PROJECT_TAGS_MAX, PROJECT_TAG_MAX_CHARS } from '@shared/studio/project-tags';
import { addTags, removeTag, suggestTags, tagsFull } from '../services/tag-edit';
import { LOOK } from './prism-look';

interface Props {
  tags: readonly string[];
  /** Tags other projects use. */
  known: readonly string[];
  onChange: (tags: string[]) => void;
  autoFocus?: boolean;
}

/** A project's tags as chips, and a box to add more (Enter or a comma). */
export function TagEditor({ tags, known, onChange, autoFocus }: Props) {
  const [typed, setTyped] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const inputId = useId();
  const hintId = useId();
  const full = tagsFull(tags);
  const suggestions = suggestTags(known, tags, typed);

  const add = (text: string) => {
    const next = addTags(tags, text);
    if (next.length !== tags.length) onChange(next);
    setTyped('');
  };
  const remove = (tag: string) => {
    onChange(removeTag(tags, tag));
    inputRef.current?.focus(); // the pressed button is gone
  };

  return (
    <div
      ref={rootRef}
      className="flex flex-col gap-1.5"
      data-tag-editor
      onBlur={(event) => {
        // Leaving the editor keeps what was typed; moving to a suggestion does not.
        if (!rootRef.current?.contains(event.relatedTarget as Node | null) && typed.trim() !== '') add(typed);
      }}
    >
      <label htmlFor={inputId} className={`text-[10px] ${LOOK.fieldLabel}`}>
        Tags
      </label>
      <div className="flex flex-wrap items-center gap-1 min-h-[26px] px-1 py-[3px] rounded-[8px] bg-app-deep border border-border-input focus-within:border-accent">
        {tags.map((tag) => (
          <span key={tag} dir="auto" className={`flex items-center gap-0.5 max-w-full pl-1.5 rounded-[5px] text-[11px] ${LOOK.chipNeutral}`}>
            <span className="truncate">{tag}</span>
            <button
              type="button"
              aria-label={`Remove tag ${tag}`}
              title="Remove"
              onClick={() => remove(tag)}
              className={`flex items-center justify-center w-[18px] h-[18px] shrink-0 rounded-[5px] hover:text-text-primary ${LOOK.focusInset}`}
            >
              <X size={11} strokeWidth={1.75} aria-hidden />
            </button>
          </span>
        ))}
        <input
          id={inputId}
          ref={inputRef}
          dir="auto"
          value={typed}
          autoFocus={autoFocus}
          maxLength={PROJECT_TAG_MAX_CHARS}
          readOnly={full}
          aria-describedby={hintId}
          placeholder={tags.length === 0 ? 'Add a tag' : ''}
          onChange={(event) => {
            const text = event.target.value;
            if (text.includes(',')) add(text);
            else setTyped(text);
          }}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && !event.nativeEvent.isComposing) {
              event.preventDefault();
              add(typed);
            } else if (event.key === 'Backspace' && typed === '' && tags.length > 0) {
              event.preventDefault();
              onChange(tags.slice(0, -1));
            }
          }}
          className="flex-1 min-w-[80px] h-[18px] px-1 bg-transparent text-[11px] text-text-primary placeholder:text-text-dim focus:outline-none focus-visible:outline-none"
        />
      </div>
      <span id={hintId} className="text-[10px] text-text-muted">
        {full ? `A project can have up to ${PROJECT_TAGS_MAX} tags.` : 'Press Enter or comma to add a tag.'}
      </span>
      {suggestions.length > 0 && (
        <div className="flex flex-wrap gap-1" role="group" aria-label="Tags from other projects">
          {suggestions.map((tag) => (
            <button
              key={tag}
              type="button"
              dir="auto"
              aria-label={`Add tag ${tag}`}
              onClick={() => {
                add(tag);
                inputRef.current?.focus();
              }}
              className="flex items-center gap-0.5 max-w-full px-1.5 h-[20px] rounded-[5px] border border-border-input text-[10px] text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors"
            >
              <Plus size={10} strokeWidth={1.75} aria-hidden className="shrink-0" />
              <span className="truncate">{tag}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
