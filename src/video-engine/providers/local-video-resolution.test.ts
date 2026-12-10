import { describe, expect, it } from 'vitest';
import { VIDEO_MODEL_CATALOG } from '../../local-video-engine/model-registry';
import type { VideoModelMeta } from '../../local-video-engine/types';
import { sizeForAspect } from './local-video-request';
import { localResolutionsFor, sizeForResolution } from './local-video-resolution';

const WAN22_5B = 'wan22-ti2v-5b-q4';

function metaOf(id: string): VideoModelMeta {
  const profile = VIDEO_MODEL_CATALOG.find((p) => p.id === id);
  if (!profile) throw new Error(`no catalogue entry "${id}"`);
  return profile.meta;
}

/** (resolution, aspect) → the size the engine is asked for. */
const SIZES: Array<[string, string, number, number]> = [
  ['480p', '16:9', 832, 480],
  ['480p', '9:16', 480, 832],
  ['480p', '1:1', 480, 480],
  ['720p', '16:9', 1280, 704],
  ['720p', '9:16', 704, 1280],
  ['720p', '1:1', 704, 704],
];

describe('X85 — the Wan 2.2 5B offers 720p beside its 480p default', () => {
  it('the 5B lists two resolutions, default first', () => {
    expect(localResolutionsFor(metaOf(WAN22_5B))).toEqual(['480p', '720p']);
  });

  it('no other catalogue model offers a second size', () => {
    const others = VIDEO_MODEL_CATALOG.filter((p) => p.id !== WAN22_5B);
    expect(others.length).toBeGreaterThan(0);
    for (const profile of others) {
      expect(localResolutionsFor(profile.meta), profile.id).toBeUndefined();
    }
    expect(localResolutionsFor(metaOf('wan21-t2v-1.3b-q4'))).toBeUndefined();
  });

  it('the first stated size of an entry is its default size', () => {
    const first = metaOf(WAN22_5B).sizes?.[0];
    expect(first).toEqual({ label: '480p', width: 832, height: 480 });
    for (const profile of VIDEO_MODEL_CATALOG) {
      const size = profile.meta.sizes?.[0];
      if (!size) continue;
      const { width, height } = profile.meta.defaults;
      expect([size.width, size.height], profile.id).toEqual([width, height]);
    }
  });

  it.each(SIZES)('%s at %s is %i×%i', (resolution, aspect, width, height) => {
    expect(sizeForAspect(sizeForResolution(metaOf(WAN22_5B), resolution), aspect)).toEqual({ width, height });
  });

  it('no resolution, or one the model does not list, falls back to the default size', () => {
    const meta = metaOf(WAN22_5B);
    expect(sizeForResolution(meta, undefined)).toEqual({ width: 832, height: 480 });
    expect(sizeForResolution(meta, '')).toEqual({ width: 832, height: 480 });
    expect(sizeForResolution(meta, '1080p')).toEqual({ width: 832, height: 480 });
  });

  it('a model with no stated sizes ignores the resolution', () => {
    const meta = metaOf('wan21-t2v-1.3b-q4');
    const { width, height } = meta.defaults;
    expect(sizeForResolution(meta, '720p')).toEqual({ width, height });
  });
});
