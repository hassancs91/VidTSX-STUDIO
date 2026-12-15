import { describe, expect, it } from 'vitest';
import { normalizeDoneAt } from './project-done';

describe('normalizeDoneAt', () => {
  it('keeps valid ISO timestamps and date strings', () => {
    expect(normalizeDoneAt('2026-12-12T10:30:00.000Z')).toBe('2026-12-12T10:30:00.000Z');
    expect(normalizeDoneAt('  2026-12-12  ')).toBe('2026-12-12T00:00:00.000Z');
  });

  it('drops non-strings, empty values, non-ISO text, and invalid dates', () => {
    for (const bad of [undefined, null, true, 12345, {}, [], '', '   ', 'not-a-date', '12345', '2026-99-99']) {
      expect(normalizeDoneAt(bad)).toBeUndefined();
    }
  });
});
