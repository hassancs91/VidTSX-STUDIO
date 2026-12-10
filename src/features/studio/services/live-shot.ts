// Agent shots land as they finish (1.5 sitting, Hasan 2026-12-02): the user
// watches the edit grow and can play a shot while the next one builds. A live
// clip is a PREVIEW of the pass: the shot plan the agent proposes afterwards
// re-places those shots where the plan says (Apply) or removes them (Reject).
// Pure functions; the reducer owns the undo steps.

import type { StudioProposal, StudioProposalItem, StudioShot, StudioTimeline } from '../types';
import { applyShotProposal } from './apply-shot-proposal';
import { removeClipsForShot } from './shot-ops';

/** `origin.proposalId` of a clip placed live, before any proposal exists. */
export const LIVE_SHOT_PROPOSAL_ID = 'live-shot';

function isLiveClipOf(shotId: string | undefined) {
  return (c: { tsx?: { shotId: string }; origin?: { proposalId?: string } }) =>
    c.origin?.proposalId === LIVE_SHOT_PROPOSAL_ID && (shotId === undefined || c.tsx?.shotId === shotId);
}

/** Where the last live clip ends — unanchored shots queue up after it, in build order. */
function liveCursor(timeline: StudioTimeline): number {
  let end = 0;
  for (const track of timeline.tracks) {
    for (const clip of track.clips) {
      if (isLiveClipOf(undefined)(clip)) end = Math.max(end, clip.timelineStart + clip.duration);
    }
  }
  return end;
}

/**
 * Place one READY agent shot as a live clip: at its anchor when it has one,
 * else after the previous live clip. Identity when it is not ready or a clip
 * already shows it (a re-delivered ready event must not place it twice).
 */
export function placeLiveShot(timeline: StudioTimeline, shot: StudioShot): StudioTimeline {
  if (shot.status !== 'ready') return timeline;
  if (timeline.tracks.some((t) => t.clips.some((c) => c.tsx?.shotId === shot.id))) return timeline;
  const duration = shot.config ? shot.config.durationInFrames / shot.config.fps : undefined;
  const item: StudioProposalItem = {
    id: `live_${shot.id}`,
    status: 'accepted',
    shotId: shot.id,
    mode: shot.kind === 'cutaway' ? 'cutaway' : 'overlay',
    ...(shot.anchor
      ? { assetId: shot.anchor.assetId, sourceStart: shot.anchor.sourceStart, sourceEnd: shot.anchor.sourceEnd }
      : { timelineStart: liveCursor(timeline) }),
    ...(duration !== undefined ? { duration } : {}),
  };
  const proposal: StudioProposal = {
    id: LIVE_SHOT_PROPOSAL_ID,
    kind: 'shot-plan',
    status: 'proposed',
    createdAt: '',
    items: [item],
  };
  return applyShotProposal(timeline, proposal, [shot]);
}

/**
 * The live clips of the shots a plan names, taken off before the plan is
 * applied or rejected — the plan decides where (and whether) they go. Clips
 * the user placed by hand, and other passes' clips, are never touched.
 */
export function removeLiveClips(timeline: StudioTimeline, proposal: StudioProposal): StudioTimeline {
  if (proposal.kind !== 'shot-plan') return timeline;
  let next = timeline;
  for (const item of proposal.items) {
    if (!item.shotId) continue;
    const onlyLive = next.tracks.some((t) => t.clips.some(isLiveClipOf(item.shotId)));
    if (!onlyLive) continue;
    const handPlaced = next.tracks.some((t) =>
      t.clips.some((c) => c.tsx?.shotId === item.shotId && !isLiveClipOf(item.shotId)(c)),
    );
    if (handPlaced) {
      // Keep the user's own copy: drop just the live one.
      next = {
        ...next,
        tracks: next.tracks.map((t) => ({ ...t, clips: t.clips.filter((c) => !isLiveClipOf(item.shotId)(c)) })),
      };
    } else {
      next = removeClipsForShot(next, item.shotId);
    }
  }
  return next;
}
