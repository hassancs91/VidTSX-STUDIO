import { describe, expect, it } from 'vitest';
import { evaluateFit } from './fit';

const GB = 1_000_000_000;

// Bug V1 (part 2): the badge graded VRAM only, so a Wan model whose catalog
// RAM minimum the machine misses still read "Fits" (the T4 box had 15.8 GB of
// RAM, the 5B/14B rows ask 24/32 GB).
describe('evaluateFit — RAM minimum (V1)', () => {
  const wan5b = { minVramGB: 12, minRamGB: 24, sizeBytes: 3 * GB };

  it('warns when the machine has less RAM than the model needs, even if VRAM fits', () => {
    const fit = evaluateFit(wan5b, { vramGB: 22.5, ramGB: 15.8 });
    expect(fit.level).toBe('low-ram');
    expect(fit.canOffload).toBe(true);
    expect(fit.reason).toContain('24 GB');
    expect(fit.reason).toContain('15.8 GB');
  });

  it('warns on a tight VRAM fit too', () => {
    expect(evaluateFit(wan5b, { vramGB: 11, ramGB: 16 }).level).toBe('low-ram');
  });

  it('counts a nominal machine as meeting its size (16 GB reports ~15.8, 32 GB ~31.7)', () => {
    expect(evaluateFit({ ...wan5b, minRamGB: 16 }, { vramGB: 22.5, ramGB: 15.8 }).level).toBe('ok');
    expect(evaluateFit({ ...wan5b, minRamGB: 32 }, { vramGB: 22.5, ramGB: 31.7 }).level).toBe('ok');
  });

  it('never guesses when RAM is unknown', () => {
    expect(evaluateFit(wan5b, { vramGB: 22.5, ramGB: null }).level).toBe('ok');
    expect(evaluateFit(wan5b, { vramGB: 22.5 }).level).toBe('ok');
  });

  it('still warns on known low RAM when VRAM is unknown (RAM is a fact, not a guess)', () => {
    expect(evaluateFit(wan5b, { vramGB: null, ramGB: 15.8 }).level).toBe('low-ram');
  });

  it('keeps the offload / wont-fit verdicts (the generation preflight acts on them) and names the RAM', () => {
    const offload = evaluateFit({ minVramGB: 16, minRamGB: 32, sizeBytes: 9 * GB }, { vramGB: 8, ramGB: 24 });
    expect(offload.level).toBe('offload');
    expect(offload.reason).toContain('32 GB');
    const wontFit = evaluateFit({ minVramGB: 16, minRamGB: 32, sizeBytes: 20 * GB }, { vramGB: 8, ramGB: 16 });
    expect(wontFit.level).toBe('wont-fit');
  });

  it('changes nothing for a model without a RAM minimum', () => {
    expect(evaluateFit({ minVramGB: 6, sizeBytes: 1 * GB }, { vramGB: 8, ramGB: 4 }).level).toBe('ok');
  });
});
