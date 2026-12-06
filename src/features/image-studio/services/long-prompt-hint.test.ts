// T85: a long prompt makes MOSS-Image much slower; Image Studio says so before Generate.
import { describe, expect, it } from 'vitest';
import { LONG_PROMPT_CHARS, longPromptHint, promptSlowdownFactor } from './long-prompt-hint';

describe('longPromptHint', () => {
  it('warns for a long MOSS prompt with the expected slowdown', () => {
    const hint = longPromptHint('x'.repeat(8000), true);
    expect(hint).toContain('8,000 characters');
    expect(hint).toContain('about 1.4× the usual time');
  });

  it('says nothing for a short MOSS prompt', () => {
    expect(longPromptHint('a red fox in the snow, golden hour', true)).toBeNull();
    expect(longPromptHint('x'.repeat(LONG_PROMPT_CHARS - 1), true)).toBeNull();
  });

  it('says nothing for other models, however long the prompt', () => {
    expect(longPromptHint('x'.repeat(8000), false)).toBeNull();
    expect(longPromptHint('x'.repeat(8000), undefined)).toBeNull();
  });

  it('matches the re-timed T4 runs (80 chars ≈ 1×, 8,000 chars ≈ 8.85 / 6.5 s per step)', () => {
    expect(promptSlowdownFactor(80)).toBeCloseTo(1, 1);
    expect(promptSlowdownFactor(8000)).toBeCloseTo(8.85 / 6.5, 1);
  });

  it('never goes below 1× (an empty prompt)', () => {
    expect(promptSlowdownFactor(0)).toBe(1);
    expect(promptSlowdownFactor(-5)).toBe(1);
  });
});
