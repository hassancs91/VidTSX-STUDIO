import { memo } from 'react';
import type { StudioClip, StudioClipKind } from '../../types';
import { EFFECT_WARNING_TEXT, type EffectStatus } from '../../services/filter-status';
import { secondsToPx } from '../../services/timeline-view';
import { ClipWaveform } from './ClipWaveform';

export type ClipDragKind = 'move' | 'trim-start' | 'trim-end' | 'fade-in' | 'fade-out';

export interface ClipWaveformData {
  peaks: number[];
  peaksPerSecond: number;
}

interface Props {
  clip: StudioClip;
  label: string;
  pxPerSecond: number;
  heightPx: number;
  selected: boolean;
  thumbnail: string | null;
  waveform: ClipWaveformData | null;
  /** The clip's source file is gone from disk (Slice F) — warning tint. */
  missing?: boolean;
  /** The clip carries filters (FILTER_PACKS_DESIGN.md) — the `fx` chip: accent
   *  when set, amber when a pack is missing (the clip plays plain). */
  effect?: EffectStatus;
  onPointerDown: (event: React.PointerEvent, clip: StudioClip, kind: ClipDragKind) => void;
  onContextMenu?: (event: React.MouseEvent, clip: StudioClip) => void;
}

const AUDIO_KINDS: ReadonlySet<StudioClipKind> = new Set(['video', 'audio', 'sfx']);

/** Prism clip colors by kind (PRISM_RESTYLE_PLAN §4): a low-alpha fill with a
 *  stronger border, both mixed from tokens so no color literal lives here. */
function tint(token: string, percent: number): string {
  return `color-mix(in srgb, var(${token}) ${percent}%, transparent)`;
}

const KIND_STYLE: Record<StudioClipKind, { fill: string; border: string }> = {
  video: { fill: tint('--color-accent-indigo', 20), border: tint('--color-accent-indigo', 60) },
  image: { fill: tint('--color-accent-amber', 18), border: tint('--color-accent-amber', 55) },
  audio: { fill: tint('--color-accent-green', 16), border: tint('--color-accent-green', 50) },
  sfx: { fill: tint('--color-accent-green', 16), border: tint('--color-accent-green', 50) },
  tsx: { fill: tint('--color-accent-lilac', 18), border: tint('--color-accent-lilac', 60) },
  caption: { fill: tint('--color-accent-pink', 16), border: tint('--color-accent-pink', 55) },
};

const MISSING_FILL = tint('--color-accent-red', 22);

// Black / white literals further down (label shadow, fade wedges, fade and trim
// handles) are on purpose: they sit on clip media (PRISM_RESTYLE_PLAN §3 rule 7).
const HANDLE_WIDTH = 7;

function TimelineClipInner({
  clip,
  label,
  pxPerSecond,
  heightPx,
  selected,
  thumbnail,
  waveform,
  missing,
  effect,
  onPointerDown,
  onContextMenu,
}: Props) {
  const width = Math.max(2, secondsToPx(clip.duration, pxPerSecond));
  const left = secondsToPx(clip.timelineStart, pxPerSecond);
  const style = KIND_STYLE[clip.kind] ?? KIND_STYLE.video;
  const showHandles = width > HANDLE_WIDTH * 3;
  const hasAudio = AUDIO_KINDS.has(clip.kind);
  const fadeInPx = hasAudio ? secondsToPx(clip.fadeInSec ?? 0, pxPerSecond) : 0;
  const fadeOutPx = hasAudio ? secondsToPx(clip.fadeOutSec ?? 0, pxPerSecond) : 0;

  return (
    <div
      className="absolute top-[3px] rounded-[4px] overflow-hidden cursor-grab active:cursor-grabbing group"
      style={{
        left,
        width,
        height: heightPx - 6,
        backgroundColor: missing ? MISSING_FILL : style.fill,
        border: missing
          ? '1px solid var(--color-accent-red)'
          : selected
            ? '1px solid var(--color-text-primary)'
            : `1px solid ${style.border}`,
        boxShadow: selected ? 'var(--shadow-fringe)' : 'none',
      }}
      onPointerDown={(e) => onPointerDown(e, clip, 'move')}
      onContextMenu={(e) => onContextMenu?.(e, clip)}
      title={missing ? `${label} — source file missing` : label}
    >
      {thumbnail && (
        <div
          className="absolute inset-y-0 left-0 w-[38px] bg-cover bg-center opacity-70 pointer-events-none"
          style={{ backgroundImage: `url(${thumbnail})` }}
        />
      )}

      {waveform && (
        <ClipWaveform
          peaks={waveform.peaks}
          peaksPerSecond={waveform.peaksPerSecond}
          sourceIn={clip.sourceIn ?? 0}
          durationSeconds={clip.duration}
          widthPx={width}
          heightPx={Math.max(10, (heightPx - 6) * 0.5)}
        />
      )}

      <span
        className="absolute top-[2px] left-0 right-0 px-[5px] text-[9px] leading-[12px] text-text-primary truncate pointer-events-none"
        style={{ paddingLeft: thumbnail ? 42 : 5, paddingRight: effect?.analysis ? (width > 200 ? 140 : 44) : effect ? 24 : 5, textShadow: '0 1px 2px rgba(0,0,0,0.7)' }}
      >
        {label}
      </span>

      {effect && width > 40 && (
        <span
          data-clip-fx={effect.warning ?? (effect.analysis ? 'analyzing' : effect.label === 'off' ? 'off' : 'set')}
          data-clip-fx-percent={effect.analysis ? effect.analysis.percent : undefined}
          title={effect.warning ? `${effect.label}\n${EFFECT_WARNING_TEXT[effect.warning]}` : effect.analysis ? `${effect.label}\n${effect.analysis.message} — the clip plays plain until the track lands` : effect.label}
          className="absolute top-[2px] right-[3px] text-[8px] leading-[12px] px-[4px] rounded-[3px] pointer-events-none font-medium whitespace-nowrap"
          style={{
            background: effect.warning ? 'var(--color-accent-amber)' : effect.analysis ? 'var(--color-scrim)' : effect.label === 'off' ? 'var(--color-scrim)' : 'var(--color-accent)',
            color: effect.analysis ? 'var(--color-accent)' : effect.label === 'off' && !effect.warning ? 'var(--color-text-muted)' : 'var(--color-on-accent)',
            ...(effect.analysis ? { border: '0.5px solid var(--color-accent)' } : {}),
          }}
        >
          {effect.analysis ? (width > 200 ? effect.analysis.message : `${effect.analysis.percent}%`) : 'fx'}
        </span>
      )}

      {(fadeInPx > 0 || fadeOutPx > 0) && (
        <FadeRamps widthPx={width} heightPx={heightPx - 6} fadeInPx={fadeInPx} fadeOutPx={fadeOutPx} />
      )}

      {showHandles && (
        <>
          <TrimHandle side="start" onPointerDown={(e) => onPointerDown(e, clip, 'trim-start')} />
          <TrimHandle side="end" onPointerDown={(e) => onPointerDown(e, clip, 'trim-end')} />
        </>
      )}
      {showHandles && hasAudio && (
        <>
          <FadeHandle
            side="start"
            offsetPx={fadeInPx}
            widthPx={width}
            onPointerDown={(e) => onPointerDown(e, clip, 'fade-in')}
          />
          <FadeHandle
            side="end"
            offsetPx={fadeOutPx}
            widthPx={width}
            onPointerDown={(e) => onPointerDown(e, clip, 'fade-out')}
          />
        </>
      )}
    </div>
  );
}

/** Translucent wedges showing the audible fade ramps. */
function FadeRamps({
  widthPx,
  heightPx,
  fadeInPx,
  fadeOutPx,
}: {
  widthPx: number;
  heightPx: number;
  fadeInPx: number;
  fadeOutPx: number;
}) {
  const h = heightPx;
  return (
    <svg
      className="absolute inset-0 pointer-events-none"
      width={widthPx}
      height={h}
      aria-hidden
    >
      {fadeInPx > 0 && (
        <polygon points={`0,0 ${fadeInPx},0 0,${h}`} fill="rgba(0,0,0,0.45)" />
      )}
      {fadeInPx > 0 && (
        <line x1={0} y1={h} x2={fadeInPx} y2={0} stroke="rgba(255,255,255,0.6)" strokeWidth={1} />
      )}
      {fadeOutPx > 0 && (
        <polygon
          points={`${widthPx - fadeOutPx},0 ${widthPx},0 ${widthPx},${h}`}
          fill="rgba(0,0,0,0.45)"
        />
      )}
      {fadeOutPx > 0 && (
        <line
          x1={widthPx - fadeOutPx}
          y1={0}
          x2={widthPx}
          y2={h}
          stroke="rgba(255,255,255,0.6)"
          strokeWidth={1}
        />
      )}
    </svg>
  );
}

/** Top-corner dot that drags a fade length (CapCut-style). Sits where the
 *  ramp currently ends so a set fade can be grabbed again. */
function FadeHandle({
  side,
  offsetPx,
  widthPx,
  onPointerDown,
}: {
  side: 'start' | 'end';
  offsetPx: number;
  widthPx: number;
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  const x = side === 'start' ? Math.min(offsetPx, widthPx - 6) : Math.min(offsetPx, widthPx - 6);
  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        onPointerDown(e);
      }}
      title={side === 'start' ? 'Fade in' : 'Fade out'}
      className="absolute top-[1px] w-[9px] h-[9px] rounded-full cursor-ew-resize opacity-0 group-hover:opacity-100 transition-opacity z-10"
      style={{
        [side === 'start' ? 'left' : 'right']: Math.max(0, x - 4),
        backgroundColor: 'rgba(255,255,255,0.9)',
        border: '1px solid rgba(0,0,0,0.5)',
      }}
    />
  );
}

function TrimHandle({
  side,
  onPointerDown,
}: {
  side: 'start' | 'end';
  onPointerDown: (event: React.PointerEvent) => void;
}) {
  return (
    <div
      onPointerDown={(e) => {
        e.stopPropagation();
        onPointerDown(e);
      }}
      className="absolute top-0 bottom-0 z-10 cursor-col-resize opacity-0 group-hover:opacity-100 transition-opacity"
      style={{
        [side === 'start' ? 'left' : 'right']: 0,
        width: HANDLE_WIDTH,
        backgroundColor: 'rgba(255,255,255,0.55)',
      }}
    />
  );
}

/** Memoized: a drag re-renders the panel on every pointermove, and only the
 *  dragged clip's props actually change. */
export const TimelineClip = memo(TimelineClipInner);
