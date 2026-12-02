import { describe, it, expect } from 'vitest';
import type { StudioClip, StudioProposal, StudioShot, StudioTimeline } from '../types';
import { LIVE_SHOT_PROPOSAL_ID, placeLiveShot, removeLiveClips } from './live-shot';
import { timelineReducer } from '../hooks/useTimeline';

function shot(id: string, over: Partial<StudioShot> = {}): StudioShot {
  return {
    id,
    name: id,
    kind: 'cutaway',
    createdAt: '',
    activeVersion: 1,
    status: 'ready',
    origin: { by: 'agent' },
    config: { durationInFrames: 90, fps: 30, width: 1920, height: 1080 },
    ...over,
  };
}

function audioOnly(): StudioTimeline {
  const voice: StudioClip = { id: 'a', kind: 'audio', assetId: 'asset-1', timelineStart: 0, duration: 60, sourceIn: 0 };
  return {
    tracks: [
      { id: 'v1', kind: 'video', name: 'V1', clips: [] },
      { id: 'a1', kind: 'audio', name: 'A1', clips: [voice] },
    ],
  };
}

const shotClips = (t: StudioTimeline) =>
  t.tracks.flatMap((tr) => tr.clips.filter((c) => c.tsx).map((c) => ({ ...c, trackKind: tr.kind })));

function plan(items: Array<{ shotId: string; timelineStart?: number }>): StudioProposal {
  return {
    id: 'prop-shots',
    kind: 'shot-plan',
    status: 'proposed',
    createdAt: '',
    items: items.map((i, n) => ({ id: `i${n}`, status: 'accepted', ...i })),
  };
}

describe('placeLiveShot', () => {
  it('puts an anchored shot at its anchor, marked live', () => {
    const t = placeLiveShot(
      audioOnly(),
      shot('s1', { kind: 'overlay', anchor: { assetId: 'asset-1', sourceStart: 12, sourceEnd: 15 } }),
    );
    const [clip] = shotClips(t);
    expect(clip.timelineStart).toBe(12);
    expect(clip.origin?.proposalId).toBe(LIVE_SHOT_PROPOSAL_ID);
  });

  it('queues unanchored shots one after another in build order', () => {
    let t = placeLiveShot(audioOnly(), shot('s1'));
    t = placeLiveShot(t, shot('s2'));
    expect(shotClips(t).map((c) => [c.tsx?.shotId, c.timelineStart])).toEqual([
      ['s1', 0],
      ['s2', 3],
    ]);
  });

  it('never places a shot twice, nor one that is not ready', () => {
    const once = placeLiveShot(audioOnly(), shot('s1'));
    expect(placeLiveShot(once, shot('s1'))).toBe(once);
    const base = audioOnly();
    expect(placeLiveShot(base, shot('s2', { status: 'generating' }))).toBe(base);
  });
});

describe('live shots through the reducer', () => {
  const start = (shots: StudioShot[]) => ({
    projectId: 'p1',
    past: [],
    present: { timeline: audioOnly(), proposals: [], shots, captions: null, removedAssets: [], frame: { width: 1920, height: 1080 } },
    future: [],
  });

  it('places each shot as it finishes, then the plan re-places them once', () => {
    const shots = [shot('s1'), shot('s2')];
    let s = timelineReducer(start(shots), { type: 'shot-live-place', shot: shots[0] });
    s = timelineReducer(s, { type: 'shot-live-place', shot: shots[1] });
    expect(shotClips(s.present.timeline)).toHaveLength(2);

    s = timelineReducer(s, { type: 'proposal-add', proposal: plan([{ shotId: 's1', timelineStart: 20 }, { shotId: 's2', timelineStart: 40 }]) });
    s = timelineReducer(s, { type: 'proposal-apply', proposalId: 'prop-shots' });
    const clips = shotClips(s.present.timeline);
    expect(clips.map((c) => [c.tsx?.shotId, c.timelineStart, c.origin?.proposalId])).toEqual([
      ['s1', 20, 'prop-shots'],
      ['s2', 40, 'prop-shots'],
    ]);
  });

  it('rejecting the plan takes the live clips off with the shots', () => {
    const shots = [shot('s1')];
    let s = timelineReducer(start(shots), { type: 'shot-live-place', shot: shots[0] });
    s = timelineReducer(s, { type: 'proposal-add', proposal: plan([{ shotId: 's1' }]) });
    s = timelineReducer(s, { type: 'proposal-reject', proposalId: 'prop-shots' });
    expect(shotClips(s.present.timeline)).toEqual([]);
    expect(s.present.shots).toEqual([]);
  });
});

describe('removeLiveClips', () => {
  it('takes off the live clips of the shots the plan names, and only those', () => {
    let t = placeLiveShot(audioOnly(), shot('s1'));
    t = placeLiveShot(t, shot('s2'));
    const after = removeLiveClips(t, plan([{ shotId: 's1' }]));
    expect(shotClips(after).map((c) => c.tsx?.shotId)).toEqual(['s2']);
  });

  it('keeps a copy the user placed by hand', () => {
    const live = placeLiveShot(audioOnly(), shot('s1'));
    const userCopy: StudioClip = {
      id: 'mine',
      kind: 'tsx',
      timelineStart: 30,
      duration: 3,
      tsx: { shotId: 's1', mode: 'overlay' },
      origin: { by: 'user' },
    };
    const withCopy: StudioTimeline = {
      tracks: live.tracks.map((tr) => (tr.kind === 'video' ? { ...tr, clips: [...tr.clips, userCopy] } : tr)),
    };
    const after = removeLiveClips(withCopy, plan([{ shotId: 's1' }]));
    expect(shotClips(after).map((c) => c.id)).toEqual(['mine']);
  });
});
