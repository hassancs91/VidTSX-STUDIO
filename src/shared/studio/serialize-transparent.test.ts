import { describe, expect, it } from 'vitest';
import type { StudioClip, StudioMediaAsset, StudioProject } from '../types/studio';
import { serializeTimeline, type SerializedClip } from './serialize';

// X126: the composition's props say which video clips need frames WITH alpha.
// ClipRenderer hands `transparent` to OffthreadVideo for those and for no other.

function project(assets: StudioMediaAsset[], clips: StudioClip[]): StudioProject {
  return {
    schemaVersion: 1,
    id: 'p',
    name: 'p',
    createdAt: '',
    updatedAt: '',
    settings: { width: 1280, height: 720, fps: 30, agent: {} },
    assets,
    timeline: { tracks: [{ id: 'v1', kind: 'video', name: 'V1', clips }] },
    proposals: [],
    shots: [],
  };
}
const video = (id: string, hasAlpha?: boolean): StudioMediaAsset => ({
  id,
  kind: 'video',
  path: `C:/${id}.webm`,
  probe: { duration: 40, hasAudio: true, ...(hasAlpha !== undefined ? { hasAlpha } : {}) },
});
const clip = (id: string, assetId: string, timelineStart: number): StudioClip => ({
  id,
  kind: 'video',
  assetId,
  timelineStart,
  duration: 2,
  sourceIn: 0,
});
function serialized(assets: StudioMediaAsset[], clips: StudioClip[], resolve = (id: string): string | null => `http://x/asset?id=${id}`): SerializedClip[] {
  return serializeTimeline(project(assets, clips), resolve).tracks[0].clips;
}

describe('serializeTimeline — transparent sources (X126)', () => {
  it('a video clip of an asset whose probe says hasAlpha asks for transparent extraction', () => {
    const [overlay] = serialized([video('alpha', true)], [clip('a', 'alpha', 0)]);
    expect(overlay.src).toBe('http://x/asset?id=alpha');
    expect(overlay.transparent).toBe(true);
  });

  it('ordinary footage carries no such key: the same props as before', () => {
    const clips = serialized([video('plain', false), video('old')], [clip('a', 'plain', 0), clip('b', 'old', 2)]);
    expect(clips).toHaveLength(2);
    for (const c of clips) expect('transparent' in c, c.id).toBe(false);
  });

  it('only the clips of the alpha asset are marked', () => {
    const clips = serialized(
      [video('plain', false), video('alpha', true)],
      [clip('a', 'plain', 0), clip('b', 'alpha', 2), clip('c', 'plain', 4), clip('d', 'alpha', 6)],
    );
    expect(clips.map((c) => [c.id, c.transparent === true])).toEqual([
      ['a', false],
      ['b', true],
      ['c', false],
      ['d', true],
    ]);
  });

  it('a clip whose asset cannot be resolved is not marked', () => {
    const clips = serialized([video('alpha', true)], [clip('a', 'alpha', 0)], () => null);
    for (const c of clips) expect('transparent' in c, c.id).toBe(false);
  });
});
