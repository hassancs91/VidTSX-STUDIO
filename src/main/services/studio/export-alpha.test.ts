import { describe, expect, it, vi } from 'vitest';
import type { StudioClip, StudioMediaAsset, StudioProject } from '../../../shared/types/studio';

// The default prober is not under test here (it is probeMedia, see
// media-import-alpha.test.ts); every case injects its own.
vi.mock('./media-import', () => ({ probeMedia: vi.fn() }));

import { resolveAlphaFlags } from './export-alpha';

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
const clip = (id: string, assetId: string, timelineStart: number, kind: StudioClip['kind'] = 'video'): StudioClip => ({
  id,
  kind,
  assetId,
  timelineStart,
  duration: 2,
  sourceIn: 0,
});
const NONE: ReadonlySet<string> = new Set<string>();

describe('resolveAlphaFlags (X126)', () => {
  it('an asset from before 2.0 (no flag) is probed once, by its original path', async () => {
    const probe = vi.fn(async (_path: string) => true);
    const input = project([video('old')], [clip('a', 'old', 0), clip('b', 'old', 2)]);
    const out = await resolveAlphaFlags(input, NONE, probe);
    expect(probe).toHaveBeenCalledTimes(1);
    expect(probe).toHaveBeenCalledWith('C:/old.webm');
    expect(out.assets[0].probe.hasAlpha).toBe(true);
    // The document handed in is not touched: nothing is migrated.
    expect(input.assets[0].probe.hasAlpha).toBeUndefined();
  });

  it('a probe that finds no alpha settles the flag as false', async () => {
    const probe = vi.fn(async (_path: string) => false);
    const out = await resolveAlphaFlags(project([video('old')], [clip('a', 'old', 0)]), NONE, probe);
    expect(out.assets[0].probe.hasAlpha).toBe(false);
  });

  it('a recorded flag is trusted: no probe, the same project object', async () => {
    const probe = vi.fn(async (_path: string) => true);
    const input = project([video('a', true), video('b', false)], [clip('1', 'a', 0), clip('2', 'b', 2)]);
    expect(await resolveAlphaFlags(input, NONE, probe)).toBe(input);
    expect(probe).not.toHaveBeenCalled();
  });

  it('an asset read from its proxy is opaque whatever its flag, and is not probed', async () => {
    const probe = vi.fn(async (_path: string) => true);
    const input = project([video('a', true), video('old')], [clip('1', 'a', 0), clip('2', 'old', 2)]);
    const out = await resolveAlphaFlags(input, new Set(['a', 'old']), probe);
    expect(out.assets.map((a) => a.probe.hasAlpha)).toEqual([false, false]);
    expect(probe).not.toHaveBeenCalled();
  });

  it('assets no video clip plays are left alone', async () => {
    const probe = vi.fn(async (_path: string) => true);
    const music: StudioMediaAsset = { id: 'm', kind: 'audio', path: 'C:/m.mp3', probe: { duration: 9, hasAudio: true } };
    const input = project([video('unused'), music], [clip('1', 'm', 0, 'audio')]);
    expect(await resolveAlphaFlags(input, NONE, probe)).toBe(input);
    expect(probe).not.toHaveBeenCalled();
  });
});
