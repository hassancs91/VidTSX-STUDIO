// T91 (review T05, worker 18): re-timed on the Vagon T4 in the installed app (MOSS-Image Q4,
// 1024², seed 42, nothing offloaded). Per step, from 12-step minus 4-step runs: 80-character
// prompt 6.5 s, 8,000-character prompt 8.85 s (≈ 1.4×); at 50 steps ≈ 336 s vs ≈ 457 s.
// The hint promised "about 5×"; fixed in T91 (worker 19).
import { describe, expect, it } from 'vitest';
import { longPromptHint, promptSlowdownFactor } from './long-prompt-hint';

describe('long-prompt hint against the re-timed T4 runs (T91)', () => {
  it('the factor for 8,000 characters is near the measured 1.4×', () => {
    const f = promptSlowdownFactor(8000);
    expect(f).toBeGreaterThanOrEqual(1.2);
    expect(f).toBeLessThanOrEqual(1.8);
  });

  it('the hint does not promise about 5× for 8,000 characters', () => {
    expect(longPromptHint('x'.repeat(8000), true)).not.toContain('about 5×');
  });
});
