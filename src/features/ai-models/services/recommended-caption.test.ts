import { describe, expect, it } from 'vitest';
import { recommendedCaption } from './recommended-caption';

const TESTED = 'Tested marks a model a release pass generated a clip from on a supported machine.';

describe('recommendedCaption', () => {
  it('explains the Tested chip alone when one model is listed', () => {
    expect(recommendedCaption(1)).toBe(TESTED);
  });

  it('adds the order of the list when several models are listed', () => {
    expect(recommendedCaption(2)).toBe(`Picks across hardware tiers, smallest first. ${TESTED}`);
    expect(recommendedCaption(5)).toBe(recommendedCaption(2));
  });

  it('says nothing when no model is listed: the panel shows its own empty line', () => {
    expect(recommendedCaption(0)).toBeUndefined();
  });

  it('never names a number, so a catalogue change cannot leave a stale count behind', () => {
    for (const count of [1, 2, 3, 5, 12]) {
      expect(recommendedCaption(count)).not.toMatch(
        /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten)\b/i,
      );
    }
  });
});
