import { describe, it, expect } from 'vitest';
import { imageCostHint } from './cost-hint';

describe('imageCostHint (RPS-1)', () => {
  it('prices a cloud model per image, times the count', () => {
    expect(imageCostHint('fal', 'nano-banana-pro', 1)).toBe('Ctrl+Enter · ~$0.15 estimated');
    expect(imageCostHint('fal', 'nano-banana-2', 2)).toBe('Ctrl+Enter · ~$0.08 estimated');
  });

  it('says local runs are free and CLI runs are on the plan', () => {
    expect(imageCostHint('local', 'bk-sdm-tiny-q4_0', 1)).toBe('Ctrl+Enter · free, runs on this computer');
    expect(imageCostHint('gemini-cli', 'x', 1)).toBe('Ctrl+Enter · on your plan');
    expect(imageCostHint('codex-cli', 'x', 1)).toBe('Ctrl+Enter · on your plan');
  });

  it('claims no price when the catalog has none', () => {
    expect(imageCostHint('openrouter', 'black-forest-labs/flux.2-max', 1)).toBe('Ctrl+Enter to generate');
    expect(imageCostHint(null, '', 1)).toBe('Ctrl+Enter to generate');
  });
});
