// X-D1a: the Auto Cut card's "−N s" readout must count TIMELINE seconds, the way the apply
// and the "before → after" line do. A 2× clip plays 4 source seconds in 2.

import { describe, expect, it } from 'vitest';
import type { StudioProposal, StudioTimeline } from '@shared/types/studio';
import { acceptedRemovedSeconds } from './cut-proposal';

type Item = { status: 'accepted' | 'rejected' | 'pending'; sourceStart?: number; sourceEnd?: number; assetId?: string };

function proposalOf(items: Item[]): StudioProposal {
  return {
    id: 'p1',
    kind: 'cut-plan',
    status: 'proposed',
    createdAt: '',
    items: items.map((item, i) => ({ id: `cut_${i}`, assetId: 'asset1', ...item })),
  } as StudioProposal;
}

/** One video clip of asset1 on V1; `linkedAudio` adds the same stretch of the same asset on A1. */
function timelineOf(
  speed: number,
  clip: { timelineStart: number; sourceIn: number; duration: number },
  linkedAudio = false,
): StudioTimeline {
  const speedField = speed !== 1 ? { speed } : {};
  return {
    tracks: [
      { id: 'v1', kind: 'video', name: 'V1', clips: [{ id: 'c1', kind: 'video', assetId: 'asset1', ...clip, ...speedField }] },
      ...(linkedAudio
        ? [{ id: 'a1', kind: 'audio', name: 'A1', clips: [{ id: 'c2', kind: 'audio', assetId: 'asset1', ...clip, ...speedField }] }]
        : []),
    ],
  } as StudioTimeline;
}

describe('acceptedRemovedSeconds — timeline seconds (X-D1a)', () => {
  it('equals the source seconds on a normal-speed clip', () => {
    const tl = timelineOf(1, { timelineStart: 0, sourceIn: 0, duration: 20 });
    expect(acceptedRemovedSeconds(tl, proposalOf([{ status: 'accepted', sourceStart: 4, sourceEnd: 8 }]))).toBeCloseTo(4, 6);
  });

  it('halves on a 2× clip and doubles on a 0.5× clip', () => {
    const cut = proposalOf([{ status: 'accepted', sourceStart: 4, sourceEnd: 8 }]);
    expect(acceptedRemovedSeconds(timelineOf(2, { timelineStart: 0, sourceIn: 0, duration: 10 }), cut)).toBeCloseTo(2, 6);
    expect(acceptedRemovedSeconds(timelineOf(0.5, { timelineStart: 0, sourceIn: 0, duration: 40 }), cut)).toBeCloseTo(8, 6);
  });

  it('adds the accepted items only', () => {
    const tl = timelineOf(2, { timelineStart: 0, sourceIn: 0, duration: 10 });
    const proposal = proposalOf([
      { status: 'accepted', sourceStart: 2, sourceEnd: 4 },
      { status: 'rejected', sourceStart: 6, sourceEnd: 10 },
      { status: 'pending', sourceStart: 12, sourceEnd: 14 },
      { status: 'accepted', sourceStart: 16, sourceEnd: 19 },
    ]);
    expect(acceptedRemovedSeconds(tl, proposal)).toBeCloseTo(1 + 1.5, 6);
  });

  it('counts only the part of a span the clip still plays', () => {
    // The clip plays source 4–12 at 2× (4 s on the timeline); the cut 2–6 has 4–6 inside it.
    const tl = timelineOf(2, { timelineStart: 10, sourceIn: 4, duration: 4 });
    expect(acceptedRemovedSeconds(tl, proposalOf([{ status: 'accepted', sourceStart: 2, sourceEnd: 6 }]))).toBeCloseTo(1, 6);
  });

  it('counts nothing for a span no clip plays, or an item with no span', () => {
    const tl = timelineOf(2, { timelineStart: 0, sourceIn: 0, duration: 10 });
    expect(acceptedRemovedSeconds(tl, proposalOf([{ status: 'accepted', sourceStart: 30, sourceEnd: 32 }]))).toBe(0);
    expect(acceptedRemovedSeconds(tl, proposalOf([{ status: 'accepted' }]))).toBe(0);
  });

  it('counts a stretch once when two tracks play the same asset there', () => {
    const tl = timelineOf(2, { timelineStart: 0, sourceIn: 0, duration: 10 }, true);
    expect(acceptedRemovedSeconds(tl, proposalOf([{ status: 'accepted', sourceStart: 4, sourceEnd: 8 }]))).toBeCloseTo(2, 6);
  });
});
