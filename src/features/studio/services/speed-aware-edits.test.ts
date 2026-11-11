// D1 (GPU e2e): every edit that maps TIMELINE seconds to SOURCE seconds must
// go through the clip's speed (`source = timeline × speed`). Each case runs at
// 0.5×, 1× and 2×; the 1× rows pin that normal clips are unchanged.

import { describe, it, expect } from 'vitest';
import type { StudioProposal, StudioTimeline } from '@shared/types/studio';
import { mapSourceSpanToTimeline } from '@shared/studio/source-span-map';
import { trimTimelineToRange } from '@shared/studio/trim-range';
import { trimClip, findClip } from './timeline-ops';
import { trimClipRippleAll } from './ripple-ops';
import { applyCutProposal } from './apply-cut-proposal';
import { buildPreviewTimeMap } from './preview-mapping';

const SPEEDS = [0.5, 1, 2];

/** One video clip (asset1, source 20 s) on V1 + 30 s of music on A1. */
function makeTimeline(
  speed: number,
  clip: { timelineStart: number; sourceIn: number; duration: number },
): StudioTimeline {
  return {
    tracks: [
      {
        id: 'v1',
        kind: 'video',
        name: 'V1',
        clips: [
          {
            id: 'c1',
            kind: 'video',
            assetId: 'asset1',
            ...clip,
            ...(speed !== 1 ? { speed } : {}),
          },
        ],
      },
      {
        id: 'a1',
        kind: 'audio',
        name: 'A1',
        clips: [{ id: 'm1', kind: 'audio', assetId: 'music', timelineStart: 0, duration: 30 }],
      },
    ],
  };
}

function clipOf(timeline: StudioTimeline, id = 'c1') {
  const found = findClip(timeline, id);
  if (!found) throw new Error(`clip ${id} missing`);
  return found.clip;
}

function cutProposal(sourceStart: number, sourceEnd: number): StudioProposal {
  return {
    id: 'p1',
    kind: 'cut-plan',
    status: 'proposed',
    createdAt: '',
    items: [{ id: 'cut_0', status: 'accepted', assetId: 'asset1', sourceStart, sourceEnd }],
  } as StudioProposal;
}

describe.each(SPEEDS)('D1 — speed %s×', (speed) => {
  it('trimClip start: 1 s of timeline advances sourceIn by 1 × speed', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const c = clipOf(trimClip(tl, 'c1', 'start', 1, 20));
    expect(c.timelineStart).toBeCloseTo(1, 9);
    expect(c.sourceIn).toBeCloseTo(speed, 9);
    expect(c.duration).toBeCloseTo(20 / speed - 1, 9);
  });

  it('trimClip start leftwards reveals source back to its first frame, not further', () => {
    const tl = makeTimeline(speed, { timelineStart: 10, sourceIn: 4, duration: 8 / speed });
    const c = clipOf(trimClip(tl, 'c1', 'start', 0, 20));
    expect(c.timelineStart).toBeCloseTo(10 - 4 / speed, 9);
    expect(c.sourceIn).toBeCloseTo(0, 9);
    expect(c.duration).toBeCloseTo(12 / speed, 9);
  });

  it('trimClip end stops at the last source frame (source left ÷ speed)', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 4, duration: 8 / speed });
    const c = clipOf(trimClip(tl, 'c1', 'end', 100, 20));
    expect(c.duration).toBeCloseTo(16 / speed, 9);
    expect(c.sourceIn).toBe(4);
  });

  it('trimClipRippleAll start on the master lane advances sourceIn by delta × speed', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const out = trimClipRippleAll(tl, 'c1', 'start', 1, 20);
    const c = clipOf(out);
    expect(c.timelineStart).toBeCloseTo(0, 9);
    expect(c.sourceIn).toBeCloseTo(speed, 9);
    expect(clipOf(out, 'm1').duration).toBeCloseTo(29, 9);
  });

  it('trimClipRippleAll reveal on the master lane stops at source 0', () => {
    const tl = makeTimeline(speed, { timelineStart: 10, sourceIn: 4, duration: 8 / speed });
    const c = clipOf(trimClipRippleAll(tl, 'c1', 'start', 0, 20));
    expect(c.timelineStart).toBeCloseTo(10, 9);
    expect(c.sourceIn).toBeCloseTo(0, 9);
    expect(c.duration).toBeCloseTo(12 / speed, 9);
  });

  it('applyCutProposal removes source 4–6 s = 2 ÷ speed of timeline, keeps the rest of the source', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const clips = applyCutProposal(tl, cutProposal(4, 6)).tracks[0].clips;
    expect(clips).toHaveLength(2);
    expect(clips[0].sourceIn).toBeCloseTo(0, 9);
    expect(clips[0].duration).toBeCloseTo(4 / speed, 9);
    expect(clips[1].sourceIn).toBeCloseTo(6, 9);
    expect(clips[1].timelineStart).toBeCloseTo(4 / speed, 9);
    expect(clips[1].duration).toBeCloseTo(14 / speed, 9);
  });

  it('applyCutProposal reaches a cut past sourceIn + duration (the clip plays duration × speed of source)', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const clips = applyCutProposal(tl, cutProposal(15, 17)).tracks[0].clips;
    expect(clips).toHaveLength(2);
    expect(clips[1].sourceIn).toBeCloseTo(17, 9);
    expect(clips[1].duration).toBeCloseTo(3 / speed, 9);
  });

  it('mapSourceSpanToTimeline puts source 4–6 s at timeline 4/speed–6/speed', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const [region] = mapSourceSpanToTimeline(tl, { assetId: 'asset1', sourceStart: 4, sourceEnd: 6 });
    expect(region.start).toBeCloseTo(4 / speed, 9);
    expect(region.end).toBeCloseTo(6 / speed, 9);
  });

  it('preview map: a result time after the cut maps back to the original timeline through speed', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const map = buildPreviewTimeMap(tl, applyCutProposal(tl, cutProposal(4, 6)));
    // Result piece 2 starts at 4/speed and plays source 6 s, which sat at 6/speed originally.
    expect(map?.toOriginal(4 / speed + 0.5)).toBeCloseTo(6 / speed + 0.5, 6);
  });

  it('trimTimelineToRange advances sourceIn by the head cut × speed', () => {
    const tl = makeTimeline(speed, { timelineStart: 0, sourceIn: 0, duration: 20 / speed });
    const c = trimTimelineToRange(tl, 1, 5, 30).tracks[0].clips[0];
    expect(c.sourceIn).toBeCloseTo(speed, 9);
  });
});
