import { describe, expect, it } from 'vitest';
import { VIDEO_MODEL_CATALOG, type VideoModelProfile } from './model-registry';
import { VIDEO_COMPUTE_PROFILES, planVideoOffload } from './video-memory-estimate';

// Bug V1 (part 2): the Wan rows' minimums must be what the Videos panel's
// DEFAULT clip (5 s, 16:9) really needs, with the part-1 plan (VAE tiling on
// the GPU, never a CPU decode). The fit badge grades these numbers, the plan
// picks the flags; the two must not disagree ("Fits" then an offload run).

const GIB = 1024 ** 3;
/** Videos panel default clip per family: 5 s at the family's fps (4n+1 frames). */
const PANEL_DEFAULT_CLIP = {
  wan21: { width: 832, height: 480, frames: 81 },
  wan22: { width: 1280, height: 704, frames: 121 },
} as const;
/** OS + the Electron app + sd-cli's own host buffers, GiB (14B measured: no thrash at 32 GB). */
const HOST_HEADROOM_GIB = 8;

const wanRows = VIDEO_MODEL_CATALOG.filter(
  (p): p is VideoModelProfile & { meta: { family: 'wan21' | 'wan22' } } =>
    p.meta.family === 'wan21' || p.meta.family === 'wan22',
).map((p) => [p.id, p] as const);

describe('Wan catalog minimums vs the default clip (V1)', () => {
  it('covers all five Wan rows', () => {
    expect(wanRows.map(([id]) => id).sort()).toEqual([
      'wan21-i2v-14b-480p-q4',
      'wan21-t2v-1.3b-q4',
      'wan21-t2v-1.3b-q8',
      'wan21-t2v-14b-q4',
      'wan22-ti2v-5b-q4',
    ]);
  });

  it.each(wanRows)('%s: a card at minVramGB runs the default clip without weight offload', (_id, p) => {
    const family = p.meta.family;
    const minVram = p.requirements?.minVramGB ?? 0;
    const plan = planVideoOffload({ family, modelSizeBytes: p.sizeBytes, ...PANEL_DEFAULT_CLIP[family] }, minVram);
    expect(plan?.level, `peak ${plan?.peakVramGiB} GiB vs usable ${plan?.usableVramGiB}`).toBe('fits');
    expect(plan?.flags.offloadToCpu).toBe(false);
    expect(plan?.flags.vaeOnCpu).toBe(false);
  });

  it.each(wanRows)('%s: minRamGB holds the loaded weights plus OS/app headroom', (_id, p) => {
    const profile = VIDEO_COMPUTE_PROFILES[p.meta.family];
    const clipVisionGiB = p.meta.companions
      .filter((c) => c.kind === 'clip_vision')
      .reduce((sum, c) => sum + (c.sizeBytes ?? 0) / GIB, 0);
    const hostGiB =
      p.sizeBytes / GIB + (profile?.textEncoderGiB ?? 0) + (profile?.vaeGiB ?? 0) + clipVisionGiB + HOST_HEADROOM_GIB;
    expect(p.requirements?.minRamGB ?? 0).toBeGreaterThanOrEqual(hostGiB);
  });
});
