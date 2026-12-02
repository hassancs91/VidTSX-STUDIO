import { describe, it, expect } from 'vitest';
import { usageCostLabel } from './ai-usage-cost';

describe('usageCostLabel (RPS-2)', () => {
  it('shows billed calls in dollars, small ones to four places', () => {
    expect(usageCostLabel('fal', 0.35)).toBe('$0.35');
    expect(usageCostLabel('claude-api', 0.1206)).toBe('$0.12');
    expect(usageCostLabel('openrouter', 0.0072841)).toBe('$0.0073');
  });

  it('never prices a subscription row, even when the logger did', () => {
    expect(usageCostLabel('claude-subscription', 0.4455)).toBe('on plan');
    expect(usageCostLabel('gemini-cli', 0)).toBe('on plan');
    expect(usageCostLabel('codex-cli', 0)).toBe('on plan');
  });

  it('calls on-device work free and an unknown price a dash', () => {
    expect(usageCostLabel('local', 0)).toBe('free');
    expect(usageCostLabel('local-whisper', 0)).toBe('free');
    expect(usageCostLabel('openrouter', 0)).toBe('—');
  });
});
