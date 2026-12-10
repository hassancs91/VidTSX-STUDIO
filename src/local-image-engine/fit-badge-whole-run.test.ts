/**
 * E3 / FIXLOG X-I1a, on the real image estimate: Flux.1 Dev read "Fits … ~8 GB"
 * on a 16 GB card although the run loads a 9 GB text encoder and a VAE and the
 * generation path plans CPU offload for it. Graded on the whole run, the same
 * model says "offload".
 */
import { describe, expect, it } from 'vitest';
import { evaluateFit } from '@shared/model-library/fit';
import { gradeFitWithOffloadPlan } from '@shared/model-library/fit-offload';
import { estimateSdMemory, type SdMemoryInput } from './memory-estimate';

const GIB = 1024 ** 3;

const FLUX_DEV_Q4: SdMemoryInput = {
  family: 'flux1',
  model: { fileName: 'flux1-dev-Q4_K_S.gguf', sizeBytes: 6.8 * GIB },
  companions: [
    { kind: 'clip_l', fileName: 'clip_l.safetensors', sizeBytes: 0.23 * GIB },
    { kind: 't5xxl', fileName: 't5xxl_fp16.safetensors', sizeBytes: 9.1 * GIB },
    { kind: 'vae', fileName: 'ae.safetensors', sizeBytes: 0.31 * GIB },
  ],
  width: 1024,
  height: 1024,
};

describe('image fit badge on the whole run (X-I1a)', () => {
  it('Flux.1 Dev on a 16 GB card: the main file alone reads "ok", the whole run reads "offload"', () => {
    const base = evaluateFit({ sizeBytes: FLUX_DEV_Q4.model.sizeBytes }, { vramGB: 16, ramGB: 32 });
    expect(base.level).toBe('ok');

    const graded = gradeFitWithOffloadPlan(base, estimateSdMemory(FLUX_DEV_Q4), 16);
    expect(graded.level).toBe('offload');
    expect(graded.run?.textEncoderOnCpu).toBe(true);
    expect(graded.run?.fits).toBe(true);
    expect(graded.neededVramGB).toBeGreaterThan(16);
  });

  it('the same model on a 48 GB card stays "ok" with nothing moved', () => {
    const base = evaluateFit({ sizeBytes: FLUX_DEV_Q4.model.sizeBytes }, { vramGB: 48, ramGB: 64 });
    const graded = gradeFitWithOffloadPlan(base, estimateSdMemory(FLUX_DEV_Q4), 48);
    expect(graded.level).toBe('ok');
    expect(graded.run).toMatchObject({ fits: true, textEncoderOnCpu: false, vaeOnCpu: false, weightsInRam: false });
  });
});
