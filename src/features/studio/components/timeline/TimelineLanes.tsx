import type { StudioClip, StudioTimeline, StudioTrack } from '../../types';
import { clipEndTime } from '../../services/timeline-ops';
import { TRACK_HEIGHT } from '../../services/timeline-view';
import { TimelineClip, type ClipDragKind, type ClipWaveformData } from './TimelineClip';
import { TransitionJoins } from './TransitionJoins';
import type { EffectStatus } from '../../services/filter-status';
import type { JoinStatus } from '../../services/join-status';

interface Props {
  timeline: StudioTimeline;
  pxPerSecond: number;
  selectedClipIds: string[];
  /** Seconds range worth drawing — clips outside it are skipped entirely. */
  visibleFrom: number;
  visibleTo: number;
  labelFor: (clip: StudioClip) => string;
  getThumbnail: (assetId: string) => string | null;
  getWaveform: (assetId: string) => ClipWaveformData | null;
  onClipPointerDown: (event: React.PointerEvent, clip: StudioClip, kind: ClipDragKind) => void;
  onClipContextMenu: (event: React.MouseEvent, clip: StudioClip) => void;
  /** Press on empty lane space — starts the marquee (click = deselect). */
  onLanePointerDown: (event: React.PointerEvent) => void;
  /** Right-click on empty lane space — opens the track options menu (the
   *  header cell is narrow; the lane is where the mouse actually is). */
  onLaneContextMenu: (event: React.MouseEvent, track: StudioTrack) => void;
  /** Join square at a contiguous boundary — selects it / opens the picker. */
  onJoinClick: (event: React.MouseEvent, leadingClip: StudioClip) => void;
  /** The Transitions tab's target join (leading clip id). */
  targetJoinId: string | null;
  joinStatuses: ReadonlyMap<string, JoinStatus>;
  /** Per clip id: what its filters show (`effectStatuses`) — the `fx` chip. */
  effectStatuses: ReadonlyMap<string, EffectStatus>;
  /** Assets whose source file is missing — their clips get a warning tint. */
  missingAssetIds: ReadonlySet<string>;
}

/** The track lanes and their clips. */
export function TimelineLanes({
  timeline,
  pxPerSecond,
  selectedClipIds,
  visibleFrom,
  visibleTo,
  labelFor,
  getThumbnail,
  getWaveform,
  onClipPointerDown,
  onClipContextMenu,
  onLanePointerDown,
  onLaneContextMenu,
  onJoinClick,
  targetJoinId,
  joinStatuses,
  effectStatuses,
  missingAssetIds,
}: Props) {
  const selected = new Set(selectedClipIds);
  return (
    <>
      {timeline.tracks.map((track) => (
        <div
          key={track.id}
          // Audio lanes sit a shade darker (black at 25 %, as the mockup draws)
          className={track.kind === 'audio' ? 'relative bg-black/25' : 'relative'}
          style={{
            height: TRACK_HEIGHT,
            borderBottom: '0.5px solid var(--color-border)',
          }}
          onPointerDown={(e) => {
            if (e.target === e.currentTarget) onLanePointerDown(e);
          }}
          onContextMenu={(e) => {
            if (e.target === e.currentTarget) onLaneContextMenu(e, track);
          }}
        >
          {track.clips
            .filter((c) => clipEndTime(c) >= visibleFrom && c.timelineStart <= visibleTo)
            .map((clip) => (
              <TimelineClip
                key={clip.id}
                clip={clip}
                label={labelFor(clip)}
                pxPerSecond={pxPerSecond}
                heightPx={TRACK_HEIGHT}
                selected={selected.has(clip.id)}
                thumbnail={clip.assetId ? getThumbnail(clip.assetId) : null}
                waveform={clip.assetId ? getWaveform(clip.assetId) : null}
                missing={clip.assetId !== undefined && missingAssetIds.has(clip.assetId)}
                effect={effectStatuses.get(clip.id)}
                onPointerDown={onClipPointerDown}
                onContextMenu={onClipContextMenu}
              />
            ))}
          <TransitionJoins
            track={track}
            pxPerSecond={pxPerSecond}
            visibleFrom={visibleFrom}
            visibleTo={visibleTo}
            targetJoinId={targetJoinId}
            statuses={joinStatuses}
            onJoinClick={onJoinClick}
          />
        </div>
      ))}
    </>
  );
}
