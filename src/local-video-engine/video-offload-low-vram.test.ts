/**
 * E2 — "the text encoder is on the CPU at 8 GB or less".
 *
 * Runs the planner the generation path uses (`planVideoOffload`) for every
 * catalogue model of a calibrated Wan family, at the catalogue's default clip
 * (size and frames) and the main file size the catalogue declares, on an 8 GB
 * and a 6 GB card. It pins what the plan shows today, so a change to the ladder
 * or to the constants that takes the text encoder back onto a small card fails
 * here.
 */
import { describe, expect, it } from 'vitest';
import type { OffloadPlan } from '@shared/model-library/offload-plan';
import { VIDEO_MODEL_CATALOG } from './model-registry';
import { VIDEO_COMPUTE_PROFILES, planVideoOffload } from './video-memory-estimate';

const WAN_MODELS = VIDEO_MODEL_CATALOG.filter((p) => VIDEO_COMPUTE_PROFILES[p.meta.family] !== undefined);

function planFor(id: string, vramGB: number): OffloadPlan {
  const profile = WAN_MODELS.find((p) => p.id === id);
  if (!profile) throw new Error(`not a calibrated catalogue model: ${id}`);
  const { width, height, frames } = profile.meta.defaults;
  const plan = planVideoOffload(
    { family: profile.meta.family, modelSizeBytes: profile.sizeBytes, width, height, frames },
    vramGB,
  );
  if (!plan) throw new Error(`no plan for ${id}`);
  return plan;
}

/** One line per model: the plan's level, and whether the weights also go to system memory. */
function shown(vramGB: number): string[] {
  return WAN_MODELS.map((p) => {
    const plan = planFor(p.id, vramGB);
    return `${p.id}: ${plan.level}${plan.flags.offloadToCpu ? ', weights in system memory' : ''}`;
  });
}

describe('planVideoOffload on small cards — catalogue Wan models at their defaults (E2)', () => {
  it('covers the Wan models of the catalogue', () => {
    const ids = WAN_MODELS.map((p) => p.id);
    expect(ids).toContain('wan21-t2v-1.3b-q4');
    expect(ids).toContain('wan22-ti2v-5b-q4');
    expect(ids.length).toBeGreaterThanOrEqual(5);
  });

  describe.each([8, 6])('on a %i GB card', (vramGB) => {
    it.each(WAN_MODELS.map((p) => p.id))('%s: text encoder on the CPU, decode tiled on the GPU', (id) => {
      const { flags } = planFor(id, vramGB);
      expect(flags.clipOnCpu).toBe(true);
      expect(flags.vaeTiling).toBe(true);
      expect(flags.vaeOnCpu).toBe(false);
    });
  });

  // What the plan showed on 2026-11-17 (engine master-1106, constants unchanged).
  // "over" = even the last step of the ladder is above the card by the estimate:
  // the 14B models are sent with every move on and may still run out of memory.
  it('pins the plan of each model at 8 GB', () => {
    expect(shown(8)).toEqual([
      'wan21-t2v-1.3b-q4: fits',
      'wan21-t2v-1.3b-q8: fits',
      'wan22-ti2v-5b-q4: fits',
      'wan21-t2v-14b-q4: over, weights in system memory',
      'wan21-i2v-14b-480p-q4: over, weights in system memory',
    ]);
  });

  it('pins the plan of each model at 6 GB', () => {
    expect(shown(6)).toEqual([
      'wan21-t2v-1.3b-q4: fits',
      'wan21-t2v-1.3b-q8: fits',
      'wan22-ti2v-5b-q4: fits, weights in system memory',
      'wan21-t2v-14b-q4: over, weights in system memory',
      'wan21-i2v-14b-480p-q4: over, weights in system memory',
    ]);
  });
});
