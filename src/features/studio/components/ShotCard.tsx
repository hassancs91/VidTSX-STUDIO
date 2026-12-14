import { Clapperboard, Plus, Square, X } from 'lucide-react';
import type { StudioShot } from '../types';
import type { ShotJobProgress } from '../hooks/useShotJobs';
import { describeShotUsage } from '../services/asset-usage';
import type { PoolDensity } from './DensityToggle';
import { LOOK } from './prism-look';
import { ShotExportWarning } from './ShotExportWarning';

const SHOT_KIND_STYLE: Record<string, string> = {
  cutaway: LOOK.chipLilac,
  overlay: LOOK.chipBlue,
  title: LOOK.chipAmber,
};

interface Props {
  shot: StudioShot;
  density: PoolDensity;
  progress: ShotJobProgress | null;
  /** Clips playing the shot (feedback item 6). */
  used: number;
  /** Why export will refuse the shot; absent when it exports. */
  exportProblem?: string;
  onAdd: () => void;
  onRemove: () => void;
  /** Stop its build, queued or running (P3 part 5): a new shot leaves the pool, a retake or edit keeps the shot as it was. */
  onCancel: () => void;
}

function statusLine(shot: StudioShot, progress: ShotJobProgress | null, generating: boolean): string {
  if (generating) {
    return `${progress?.message ?? 'Generating…'}${progress?.percent !== undefined ? ` ${progress.percent}%` : ''}`;
  }
  if (shot.status === 'error') return 'failed — see Inspector';
  const seconds = shot.config ? ` · ${(shot.config.durationInFrames / shot.config.fps).toFixed(1)} s` : '';
  return `v${shot.activeVersion}${seconds}`;
}

/**
 * One TSX shot in the Shots tab: a row (list density) or a small tile (grid,
 * video-10 feedback item 5). Double-click or + adds it at the playhead; the X
 * asks first when the shot is on the timeline.
 */
export function ShotCard({ shot, density, progress, used, exportProblem, onAdd, onRemove, onCancel }: Props) {
  const generating = shot.status === 'generating' || progress?.status === 'generating';
  const status = statusLine(shot, progress, generating);
  const exportWarning = exportProblem && shot.status === 'ready' && !generating && (
    <ShotExportWarning shotId={shot.id} shotName={shot.name} reason={exportProblem} />
  );
  const kindChip = (
    <span
      className={`text-[8px] font-bold uppercase tracking-wide px-[5px] py-[1px] rounded-full shrink-0 ${SHOT_KIND_STYLE[shot.kind] ?? ''}`}
    >
      {shot.kind}
    </span>
  );
  const usageBadge = used > 0 && (
    <span
      data-usage-badge={shot.id}
      title={describeShotUsage(used)}
      className={`shrink-0 px-1 py-px rounded-[4px] text-[8px] font-medium ${LOOK.chipNeutral}`}
    >
      {used} clip{used === 1 ? '' : 's'}
    </span>
  );
  const actions = (
    <>
      {shot.status === 'ready' && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onAdd();
          }}
          title="Add to the timeline at the playhead"
          aria-label={`Add shot ${shot.name} to the timeline`}
          className="flex items-center justify-center w-[18px] h-[18px] rounded-[4px] focus-visible:-outline-offset-2 bg-black/40 text-text-muted hover:text-text-primary opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
        >
          <Plus size={12} strokeWidth={2} />
        </button>
      )}
      {progress?.status === 'generating' && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onCancel();
          }}
          data-shot-cancel={shot.id}
          title={
            progress.op === 'generate'
              ? 'Cancel this build: the shot is dropped from the pool'
              : 'Cancel this build: the shot keeps its current version'
          }
          aria-label={`Cancel the build of ${shot.name}`}
          className="flex items-center justify-center w-[18px] h-[18px] rounded-[4px] focus-visible:-outline-offset-2 bg-black/40 text-text-muted hover:text-accent-red shrink-0"
        >
          <Square size={9} strokeWidth={2.25} />
        </button>
      )}
      {!generating && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            onRemove();
          }}
          title={
            used > 0
              ? 'Remove the shot and its clips — asks first, the shot is on the timeline (files stay on disk)'
              : 'Remove the shot and its clips (files stay on disk)'
          }
          className="flex items-center justify-center w-[18px] h-[18px] rounded-[4px] focus-visible:-outline-offset-2 bg-black/40 text-text-muted hover:text-accent-red opacity-0 group-hover:opacity-100 transition-opacity shrink-0"
        >
          <X size={11} strokeWidth={1.75} />
        </button>
      )}
    </>
  );
  const edge = `border ${shot.status === 'error' ? 'border-accent-red' : 'border-border'}`;
  const shared = {
    'data-shot-card': shot.id,
    title: shot.status === 'error' ? (shot.error ?? 'Generation failed') : `${shot.prompt ?? shot.name}\n\nDouble-click to add at the playhead`,
    onDoubleClick: () => {
      if (shot.status === 'ready') onAdd();
    },
  };

  if (density === 'grid') {
    return (
      <div {...shared} className={`group relative min-w-0 rounded-[8px] overflow-hidden bg-app-surface ${edge}`}>
        <div className="relative aspect-video bg-app-base flex items-center justify-center">
          <Clapperboard size={16} strokeWidth={1.25} className="text-text-ghost" />
          <span className="absolute bottom-[3px] left-[3px]">{kindChip}</span>
          {used > 0 && <span className="absolute top-[3px] left-[3px]">{usageBadge}</span>}
          <span className="absolute top-[3px] right-[3px] flex items-center gap-[3px]">{actions}</span>
          {generating && (
            <span className="absolute inset-x-0 bottom-0 px-1 py-px bg-black/70 text-[8px] text-accent-light truncate">
              {status}
            </span>
          )}
        </div>
        <div className="px-1 py-[3px] min-w-0">
          <div className="text-[9px] leading-tight text-text-primary truncate">{shot.name}</div>
          {!generating && <div className="text-[8px] leading-tight text-text-muted truncate">{status}</div>}
          {exportWarning}
        </div>
      </div>
    );
  }

  return (
    <div {...shared} className={`group relative flex items-center gap-2 px-2 py-[6px] rounded-[8px] bg-app-surface ${edge}`}>
      <Clapperboard size={14} strokeWidth={1.5} className="text-text-ghost shrink-0" />
      <div className="flex flex-col min-w-0 flex-1">
        <span className="flex items-center gap-1 min-w-0">
          <span className="text-[10px] text-text-primary truncate">{shot.name}</span>
          {usageBadge}
        </span>
        <span className="text-[9px] text-text-muted truncate">{status}</span>
        {exportWarning}
      </div>
      {kindChip}
      {actions}
    </div>
  );
}
