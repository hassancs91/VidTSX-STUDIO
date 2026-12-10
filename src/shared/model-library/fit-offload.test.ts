/**
 * E3 / FIXLOG X-I1a — the fit badge graded on the whole run, not on the main
 * model file alone.
 */
import { describe, expect, it } from 'vitest';
import type { FitResult } from './fit';
import { gradeFitWithOffloadPlan } from './fit-offload';
import type { MemoryBudget } from './offload-plan';

const OK: FitResult = {
  level: 'ok',
  canOffload: true,
  reason: 'Fits your 16 GB GPU (needs ~7.8 GB).',
  neededVramGB: 7.8,
};

function fit(level: FitResult['level'], reason = `base ${level}`): FitResult {
  return { level, canOffload: level !== 'wont-fit', reason, neededVramGB: 7.8 };
}

/** Flux-like at 1024²: 6.3 GiB model, 9.4 GiB of text encoders, a decode that needs 10.5 GiB. */
const FLUX: MemoryBudget = {
  diffusion: { weightsGiB: 6.3, computeGiB: 4 },
  textEncoders: { weightsGiB: 9.4, computeGiB: 0.5 },
  vae: { weightsGiB: 0.3, computeGiB: 10.5 },
};

/** SDXL-like at 1024²: the decode is the peak, and it can be tiled. */
const SDXL: MemoryBudget = {
  diffusion: { weightsGiB: 6.5, computeGiB: 2 },
  textEncoders: { weightsGiB: 1.6, computeGiB: 0 },
  vae: { weightsGiB: 0.3, computeGiB: 11.75, tiledComputeGiB: 1.5 },
};

/** A model whose diffusion stage alone is larger than a small card. */
const HUGE: MemoryBudget = {
  diffusion: { weightsGiB: 22, computeGiB: 4 },
  textEncoders: { weightsGiB: 9.4, computeGiB: 0.5 },
  vae: { weightsGiB: 0.3, computeGiB: 10.5 },
};

describe('gradeFitWithOffloadPlan (X-I1a)', () => {
  it('turns "Fits" into "offload" when the run needs its text encoder and VAE off the GPU', () => {
    const graded = gradeFitWithOffloadPlan(OK, FLUX, 16);
    expect(graded.level).toBe('offload');
    expect(graded.canOffload).toBe(true);
    expect(graded.run).toEqual({
      fullVramGB: 26.5,
      plannedVramGB: 10.3,
      fits: true,
      textEncoderOnCpu: true,
      vaeOnCpu: true,
      weightsInRam: false,
      tiledDecode: false,
    });
    expect(graded.neededVramGB).toBe(26.5);
    expect(graded.reason).toContain('26.5 GB');
    expect(graded.reason).toContain('16 GB');
    expect(graded.reason).toContain('the text encoder on the CPU');
    expect(graded.reason).toContain('the image decode on the CPU');
  });

  it('names only the stage that moves (text encoder alone on a 24 GB card)', () => {
    const graded = gradeFitWithOffloadPlan(OK, FLUX, 24);
    expect(graded.level).toBe('offload');
    expect(graded.run?.textEncoderOnCpu).toBe(true);
    expect(graded.run?.vaeOnCpu).toBe(false);
    expect(graded.reason).toContain('the text encoder on the CPU');
    expect(graded.reason).not.toContain('image decode');
  });

  it('keeps the verdict when the whole run fits on the GPU', () => {
    const graded = gradeFitWithOffloadPlan(OK, FLUX, 32);
    expect(graded.level).toBe('ok');
    expect(graded.reason).toBe(OK.reason);
    expect(graded.neededVramGB).toBe(OK.neededVramGB);
    expect(graded.run).toMatchObject({ fits: true, textEncoderOnCpu: false, vaeOnCpu: false, weightsInRam: false });
    expect(graded.run?.plannedVramGB).toBe(graded.run?.fullVramGB);
  });

  it('keeps "ok" for a tiled decode alone: the model is still wholly on the GPU', () => {
    const graded = gradeFitWithOffloadPlan(OK, SDXL, 12);
    expect(graded.level).toBe('ok');
    expect(graded.reason).toBe(OK.reason);
    expect(graded.run).toMatchObject({ fits: true, tiledDecode: true, textEncoderOnCpu: false, vaeOnCpu: false });
  });

  it('says so when even the last step of the plan is over the card', () => {
    const graded = gradeFitWithOffloadPlan(fit('tight'), HUGE, 8);
    expect(graded.level).toBe('offload');
    expect(graded.canOffload).toBe(true);
    expect(graded.run).toMatchObject({ fits: false, weightsInRam: true, textEncoderOnCpu: true, vaeOnCpu: true });
    expect(graded.reason).toContain('may run out of GPU memory');
  });

  it('returns the verdict untouched when VRAM is unknown', () => {
    const base = fit('unknown');
    expect(gradeFitWithOffloadPlan(base, FLUX, null)).toBe(base);
    expect(gradeFitWithOffloadPlan(base, FLUX, undefined)).toBe(base);
    expect(gradeFitWithOffloadPlan(base, FLUX, 0)).toBe(base);
  });

  it.each<FitResult['level']>(['offload', 'low-ram', 'wont-fit'])(
    'never softens or rewrites a "%s" verdict, only adds the plan',
    (level) => {
      const base = fit(level);
      const graded = gradeFitWithOffloadPlan(base, FLUX, 16);
      expect(graded.level).toBe(level);
      expect(graded.reason).toBe(base.reason);
      expect(graded.canOffload).toBe(base.canOffload);
      expect(graded.neededVramGB).toBe(base.neededVramGB);
      expect(graded.run?.textEncoderOnCpu).toBe(true);
    },
  );

  it('never upgrades: "tight" stays "tight" when the plan fits with no flags', () => {
    const graded = gradeFitWithOffloadPlan(fit('tight'), FLUX, 32);
    expect(graded.level).toBe('tight');
  });

  it('does not change the verdict it was given', () => {
    const base = { ...OK };
    gradeFitWithOffloadPlan(base, FLUX, 16);
    expect(base).toEqual(OK);
  });
});
