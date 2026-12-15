import { useCallback, useRef, useState } from 'react';
import { Check, CheckCircle2, Package, Tag, Trash2 } from 'lucide-react';
import type { StudioProjectSummary } from '@shared/ipc/types';
import { ProjectPoster, type PosterPalette } from '@shared/components/ProjectPoster';
import { formatDate, formatDayMonth } from '../services/format-time';
import { LOOK } from './prism-look';
import { ProjectCacheRow } from './ProjectCacheRow';
import { ProjectTagsPopover } from './ProjectTagsPopover';

/** Tags shown on the card's one line; the rest become a count. */
const TAGS_ON_CARD = 3;

interface Props {
  project: StudioProjectSummary;
  /** Data URL of `cache/poster.jpg`, or null for the placeholder (W6). */
  posterSrc: string | null;
  /** The project brand's palette for the placeholder; absent = UI_SPEC accent. */
  palette: PosterPalette | null;
  onOpen: () => void;
  onDelete: () => void;
  onExport: () => void;
  /** Tags used by any project, to suggest. */
  knownTags: readonly string[];
  onSetTags: (tags: string[]) => void;
  onSetDone: (done: boolean) => void;
}

/** One browser card: the poster (orientation preserved), name, meta, tags,
 *  cache row, and the hover actions (done, tags, export as package, delete). */
export function ProjectCard({ project, posterSrc, palette, onOpen, onDelete, onExport, knownTags, onSetTags, onSetDone }: Props) {
  const [confirming, setConfirming] = useState(false);
  const [editingTags, setEditingTags] = useState(false);
  const closeTags = useCallback(() => setEditingTags(false), []);
  const tagsButtonRef = useRef<HTMLButtonElement>(null);
  const isDone = Boolean(project.doneAt);
  const doneDay = project.doneAt ? formatDayMonth(project.doneAt) : '';

  return (
    <div
      className="group relative flex flex-col rounded-[12px] border border-border bg-app-surface hover:border-border-hover hover:bg-app-raise transition-colors cursor-pointer overflow-hidden"
      onClick={onOpen}
      data-project-card={project.id}
      data-project-done={isDone ? 'true' : undefined}
    >
      <div
        className={`h-[110px] flex items-center justify-center bg-app-deep px-2 transition-opacity ${
          isDone ? 'opacity-60 group-hover:opacity-100 group-focus-within:opacity-100' : ''
        }`}
      >
        <ProjectPoster
          src={posterSrc}
          width={project.width}
          height={project.height}
          name={project.name}
          palette={palette}
        />
      </div>
      <div className="px-2.5 py-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="text-[12px] font-semibold text-text-primary truncate flex-1">{project.name}</div>
          {isDone && (
            <span
              data-done-chip
              title={project.doneAt ? `Done ${formatDate(project.doneAt)}` : 'Done'}
              className="shrink-0 inline-flex items-center gap-0.5 px-1.5 rounded-[5px] text-[10px] leading-[16px] bg-accent-green/15 text-accent-green"
            >
              <Check size={10} strokeWidth={2} aria-hidden />
              {doneDay ? `Done ${doneDay}` : 'Done'}
            </span>
          )}
        </div>
        <div className="text-[10px] text-text-muted mt-0.5">
          {project.width}×{project.height} · {project.fps} fps · {project.assetCount} asset
          {project.assetCount === 1 ? '' : 's'} · {formatDate(project.updatedAt)}
        </div>
        {project.tags.length > 0 && <TagRow tags={project.tags} />}
        <ProjectCacheRow projectId={project.id} />
      </div>

      <div
        className={`absolute top-1.5 right-1.5 group-hover:opacity-100 focus-within:opacity-100 transition-opacity ${editingTags ? 'opacity-100' : 'opacity-0'}`}
        onClick={(e) => e.stopPropagation()}
      >
        {confirming ? (
          <div className="flex items-center gap-1.5 bg-app-surface border border-border-hover rounded-[7px] px-2 py-1 shadow-float">
            <button
              onClick={onDelete}
              className="text-[10px] text-accent-red hover:underline"
            >
              Delete
            </button>
            <button
              onClick={() => setConfirming(false)}
              className="text-[10px] text-text-muted hover:underline"
            >
              Cancel
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => onSetDone(!isDone)}
              data-toggle-done={project.id}
              title={isDone ? 'Mark as not done' : 'Mark as done'}
              aria-label={isDone ? `Mark ${project.name} as not done` : `Mark ${project.name} as done`}
              aria-pressed={isDone}
              className={`flex items-center justify-center w-[22px] h-[22px] rounded-[7px] bg-app-deep/75 transition-colors ${
                isDone ? 'text-accent-green hover:text-text-primary' : 'text-text-secondary hover:text-text-primary'
              }`}
            >
              <CheckCircle2 size={12} strokeWidth={1.5} aria-hidden />
            </button>
            <button
              ref={tagsButtonRef}
              onClick={() => setEditingTags((v) => !v)}
              data-edit-tags={project.id}
              title="Edit tags"
              aria-label={`Edit tags of ${project.name}`}
              aria-haspopup="dialog"
              aria-expanded={editingTags}
              className="flex items-center justify-center w-[22px] h-[22px] rounded-[7px] bg-app-deep/75 text-text-secondary hover:text-text-primary transition-colors"
            >
              <Tag size={12} strokeWidth={1.5} aria-hidden />
            </button>
            <button
              onClick={onExport}
              data-export-package={project.id}
              title="Export as a .vidtsx package — one file carrying the timeline, shots, transcripts and media"
              className="flex items-center justify-center w-[22px] h-[22px] rounded-[7px] bg-app-deep/75 text-text-secondary hover:text-text-primary transition-colors"
            >
              <Package size={12} strokeWidth={1.5} />
            </button>
            <button
              onClick={() => setConfirming(true)}
              title="Delete project"
              className="flex items-center justify-center w-[22px] h-[22px] rounded-[7px] bg-app-deep/75 text-text-secondary hover:text-accent-red transition-colors"
            >
              <Trash2 size={12} strokeWidth={1.5} />
            </button>
          </div>
        )}
      </div>
      {editingTags && tagsButtonRef.current && (
        <ProjectTagsPopover
          projectName={project.name}
          tags={project.tags}
          known={knownTags}
          anchor={tagsButtonRef.current}
          onChange={onSetTags}
          onClose={closeTags}
        />
      )}
    </div>
  );
}

function TagRow({ tags }: { tags: readonly string[] }) {
  const more = tags.length - TAGS_ON_CARD;
  return (
    <div className="flex items-center gap-1 mt-1 overflow-hidden" title={tags.join(', ')} data-card-tags>
      {tags.slice(0, TAGS_ON_CARD).map((tag) => (
        <span key={tag} dir="auto" className={`min-w-0 truncate px-1.5 rounded-[5px] text-[10px] leading-[16px] ${LOOK.chipNeutral}`}>
          {tag}
        </span>
      ))}
      {more > 0 && <span className="shrink-0 text-[10px] text-text-muted">+{more}</span>}
    </div>
  );
}
