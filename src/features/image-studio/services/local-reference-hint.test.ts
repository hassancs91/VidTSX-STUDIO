import { describe, it, expect } from 'vitest';
import { localReferenceHint, LOCAL_REFERENCE_HINT } from './local-reference-hint';

describe('localReferenceHint', () => {
  it('says nothing for a cloud provider, with or without references', () => {
    expect(localReferenceHint(false, 0)).toEqual({ hint: null, greyed: false });
    expect(localReferenceHint(false, 3)).toEqual({ hint: null, greyed: false });
  });

  it('says nothing for the Local provider while no reference is on', () => {
    expect(localReferenceHint(true, 0)).toEqual({ hint: null, greyed: false });
  });

  it('shows the hint and greys the references for Local with one reference on', () => {
    expect(localReferenceHint(true, 1)).toEqual({ hint: LOCAL_REFERENCE_HINT, greyed: true });
  });

  it('gives the same answer for several references', () => {
    expect(localReferenceHint(true, 4)).toEqual({ hint: LOCAL_REFERENCE_HINT, greyed: true });
  });

  it('treats a count that is not a positive number as no reference', () => {
    expect(localReferenceHint(true, -1)).toEqual({ hint: null, greyed: false });
    expect(localReferenceHint(true, Number.NaN)).toEqual({ hint: null, greyed: false });
  });

  it('greys the references exactly when it shows the hint', () => {
    for (const local of [true, false]) {
      for (const count of [0, 1, 2]) {
        const { hint, greyed } = localReferenceHint(local, count);
        expect(greyed).toBe(hint !== null);
      }
    }
  });

  it('keeps the hint plain and short, and tells the user both ways out', () => {
    expect(LOCAL_REFERENCE_HINT).toBe(
      'Local models cannot use reference images yet. Turn the references off, or pick a cloud model.',
    );
    expect(LOCAL_REFERENCE_HINT.length).toBeLessThanOrEqual(120);
  });
});
