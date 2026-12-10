// Settings › Render queue values (T14): what is allowed, and what a damaged
// stored value falls back to.
import { describe, expect, it } from 'vitest';
import { DEFAULT_QUEUE_LIMITS, checkLimitsChange, limitsFromStored } from './queue-limits';

const current = { heavyAtOnce: 1, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 };

describe('checkLimitsChange', () => {
  it('accepts whole numbers in range', () => {
    expect(checkLimitsChange(current, { heavyAtOnce: 2 }, 8)).toEqual({ ok: true, limits: { heavyAtOnce: 2, coresFree: 2, lightAtOnce: 2, diskFloorGb: 5 } });
    expect(checkLimitsChange(current, { coresFree: 0 }, 8)).toEqual({ ok: true, limits: { heavyAtOnce: 1, coresFree: 0, lightAtOnce: 2, diskFloorGb: 5 } });
    expect(checkLimitsChange(current, { coresFree: 7 }, 8)).toEqual({ ok: true, limits: { heavyAtOnce: 1, coresFree: 7, lightAtOnce: 2, diskFloorGb: 5 } });
  });

  it.each([0, -1, 1.5, '2', 'two', null, 9, Number.NaN])('refuses %s renders at once with a plain message', (value) => {
    const res = checkLimitsChange(current, { heavyAtOnce: value }, 8);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toBe('Renders at once must be a whole number from 1 to 8.');
  });

  it.each([-1, 8, 'lots', 2.5])('refuses %s cores left free', (value) => {
    const res = checkLimitsChange(current, { coresFree: value }, 8);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/^Cores to leave free must be a whole number from 0 to 7/);
  });

  it.each([0, 9, 1.5, 'two'])('refuses %s stills at once (T15)', (value) => {
    const res = checkLimitsChange(current, { lightAtOnce: value }, 8);
    expect(res).toEqual({ ok: false, error: 'Stills at once must be a whole number from 1 to 8.' });
  });

  it('accepts a light limit and keeps the others (T15)', () => {
    expect(checkLimitsChange(current, { lightAtOnce: 3, diskFloorGb: 5 }, 8)).toEqual({ ok: true, limits: { heavyAtOnce: 1, coresFree: 2, lightAtOnce: 3, diskFloorGb: 5 } });
    expect(limitsFromStored({ lightAtOnce: 'x' }, 8).lightAtOnce).toBe(2);
  });

  it('refuses a request that is not an object', () => {
    expect(checkLimitsChange(current, 'x', 8).ok).toBe(false);
    expect(checkLimitsChange(current, null, 8).ok).toBe(false);
  });
});

describe('disk floor (T16)', () => {
  it('accepts 0, whole and decimal GB', () => {
    for (const value of [0, 5, 2.5, 500]) {
      const res = checkLimitsChange(current, { diskFloorGb: value }, 8);
      expect(res).toEqual({ ok: true, limits: { ...current, diskFloorGb: value } });
    }
  });

  it.each([-1, -0.5, 'five', '5', null, Number.NaN, Number.POSITIVE_INFINITY, 100_001])('refuses %s with a plain message', (value) => {
    expect(checkLimitsChange(current, { diskFloorGb: value }, 8)).toEqual({
      ok: false,
      error: 'Free space to keep must be a number of GB from 0 to 100000.',
    });
  });

  it('falls back to 5 GB when the stored value is damaged', () => {
    expect(limitsFromStored({ diskFloorGb: -3 }, 8).diskFloorGb).toBe(5);
    expect(limitsFromStored({ diskFloorGb: 'x' }, 8).diskFloorGb).toBe(5);
    expect(limitsFromStored({ diskFloorGb: 12.5 }, 8).diskFloorGb).toBe(12.5);
  });
});

describe('limitsFromStored', () => {
  it('uses the defaults when nothing is stored', () => {
    expect(limitsFromStored({}, 8)).toEqual(DEFAULT_QUEUE_LIMITS);
  });

  it('ignores damaged values', () => {
    expect(limitsFromStored({ heavyAtOnce: 'x', coresFree: -3 }, 8)).toEqual(DEFAULT_QUEUE_LIMITS);
    expect(limitsFromStored({ heavyAtOnce: 3, coresFree: 1 }, 8)).toEqual({ heavyAtOnce: 3, coresFree: 1, lightAtOnce: 2, diskFloorGb: 5 });
  });

  it('never leaves more cores free than a small PC has', () => {
    expect(limitsFromStored({}, 2)).toEqual({ heavyAtOnce: 1, coresFree: 1, lightAtOnce: 2, diskFloorGb: 5 });
  });
});
