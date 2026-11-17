import { describe, expect, it, vi } from 'vitest';
import type { StudioClip, StudioMediaAsset, StudioProject } from '../../../shared/types/studio';

// The default prober is not under test here (it is probeMedia, see
// media-import-alpha.test.ts); every case injects its own.
vi.mock('./media-import', () => ({ probeMedia: vi.fn() }));

import { join } from 'path';
import { serializeTimeline } from '../../../shared/studio/serialize';
import { fillAlphaFlagsOnLoad, proxySourcePaths, resolveAlphaFlags } from './export-alpha';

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

describe('proxySourcePaths (X128)', () => {
  const CACHE = join('C:', 'proj', 'cache');
  const withProxy = (asset: StudioMediaAsset): StudioMediaAsset => ({
    ...asset,
    proxy: { path: 'proxies/' + asset.id + '.mp4', status: 'ready' },
  });

  it('an ordinary asset with a ready proxy is read from its proxy', () => {
    const input = project([withProxy(video('plain', false))], [clip('1', 'plain', 0)]);
    expect(proxySourcePaths(input, CACHE)).toEqual({ plain: join(CACHE, 'proxies', 'plain.mp4') });
  });

  it('a transparent asset is left out, so it is read from its original', () => {
    const input = project(
      [withProxy(video('overlay', true)), withProxy(video('plain', false))],
      [clip('1', 'plain', 0), clip('2', 'overlay', 2)],
    );
    expect(Object.keys(proxySourcePaths(input, CACHE))).toEqual(['plain']);
  });

  it('an asset with no proxy and an asset that is not a video are left out', () => {
    const music: StudioMediaAsset = { id: 'm', kind: 'audio', path: 'C:/m.mp3', probe: { duration: 9, hasAudio: true } };
    const input = project([video('bare', false), music], [clip('1', 'bare', 0)]);
    expect(proxySourcePaths(input, CACHE)).toEqual({});
  });

  it('a proxy-source export of an old project: the overlay is probed, read from its original and marked transparent; the footage keeps its proxy', async () => {
    const probe = vi.fn(async (filePath: string) => filePath === 'C:/overlay.webm');
    const input = project(
      [withProxy(video('footage')), withProxy(video('overlay'))],
      [clip('f', 'footage', 0), clip('o', 'overlay', 2)],
    );
    // The order createExportEntry keeps: flags first, then the proxy substitution.
    const settled = await resolveAlphaFlags(input, NONE, probe);
    const sourcePaths = proxySourcePaths(settled, CACHE);
    const read: Record<string, string> = {};
    const clips = serializeTimeline(settled, (assetId) => {
      const asset = settled.assets.find((a) => a.id === assetId);
      if (!asset) return null;
      read[assetId] = sourcePaths[assetId] ?? asset.path;
      return read[assetId];
    }).tracks[0].clips;
    expect(read).toEqual({ footage: join(CACHE, 'proxies', 'footage.mp4'), overlay: 'C:/overlay.webm' });
    expect(clips.map((c) => [c.id, c.transparent === true])).toEqual([
      ['f', false],
      ['o', true],
    ]);
  });
});

describe('fillAlphaFlagsOnLoad (X128)', () => {
  const at = (id: string, filePath: string, hasAlpha?: boolean): StudioMediaAsset => ({
    ...video(id, hasAlpha),
    path: filePath,
  });

  it('an old WebM / MOV asset (no flag) is probed once and gets the flag; the document handed in is not touched', async () => {
    const probe = vi.fn(async (filePath: string) => filePath.endsWith('.webm'));
    const input = project([at('o', 'C:/m/overlay.webm'), at('p', 'C:/m/phone.MOV')], [clip('1', 'o', 0)]);
    const out = await fillAlphaFlagsOnLoad(input, probe);
    expect(probe.mock.calls.map((c) => c[0])).toEqual(['C:/m/overlay.webm', 'C:/m/phone.MOV']);
    expect(out.assets.map((a) => a.probe.hasAlpha)).toEqual([true, false]);
    expect(input.assets.map((a) => a.probe.hasAlpha)).toEqual([undefined, undefined]);
  });

  it('a project with no such asset is not probed and comes back as the same object', async () => {
    const probe = vi.fn(async (_path: string) => true);
    const voice: StudioMediaAsset = { id: 'm', kind: 'audio', path: 'C:/m/voice.webm', probe: { duration: 9, hasAudio: true } };
    const input = project(
      [at('cam', 'C:/m/cam.mp4'), at('new', 'C:/m/new.webm', false), at('ov', 'C:/m/ov.webm', true), voice],
      [clip('1', 'cam', 0)],
    );
    expect(await fillAlphaFlagsOnLoad(input, probe)).toBe(input);
    expect(probe).not.toHaveBeenCalled();
  });

  it('a file that cannot be probed keeps no flag and never fails the load', async () => {
    const probe = vi.fn(async (filePath: string): Promise<boolean | undefined> => {
      if (filePath.includes('gone')) return undefined;
      if (filePath.includes('throws')) throw new Error('ffprobe exited 1');
      return true;
    });
    const input = project([at('a', 'C:/m/gone.webm'), at('b', 'C:/m/throws.webm'), at('c', 'C:/m/ok.webm')], []);
    const out = await fillAlphaFlagsOnLoad(input, probe);
    expect(out.assets.map((a) => a.probe.hasAlpha)).toEqual([undefined, undefined, true]);
    expect(out.assets.map((a) => 'hasAlpha' in a.probe)).toEqual([false, false, true]);
    expect(out.assets[0]).toBe(input.assets[0]);
  });

  it('a probe that never answers does not hold the load: the same project after the limit', async () => {
    const never = vi.fn((_path: string) => new Promise<boolean | undefined>(() => {}));
    const input = project([at('a', 'C:/m/slow.webm')], []);
    expect(await fillAlphaFlagsOnLoad(input, never, 20)).toBe(input);
    expect(never).toHaveBeenCalledTimes(1);
  });
});
