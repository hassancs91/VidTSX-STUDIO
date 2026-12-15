import { describe, expect, it } from 'vitest';
import { lintShotSource } from './shot-lint';

// The rules alone. The whole check (reading the imports and exports, then these
// rules) is tested in main/services/source-lint.test.ts.
const EXPORTS = ['default', 'compositionConfig'];

describe('lintShotSource', () => {
  it('judges the specifiers and exports it is given, never the text', () => {
    expect(lintShotSource(['react', 'remotion', '@vidtsx/kit'], EXPORTS)).toEqual({ ok: true, errors: [] });
    expect(lintShotSource(['three'], EXPORTS).errors[0]).toContain('Import "three" is not allowed');
    expect(lintShotSource(['./y', '/z', 'C:/abs'], EXPORTS).errors).toHaveLength(3);
  });

  it('requires default and compositionConfig exports from the parsed export list', () => {
    expect(lintShotSource([], ['compositionConfig']).errors).toEqual([
      'The composition must have a default export (its component).',
    ]);
    expect(lintShotSource([], ['default']).errors).toEqual([
      'The composition must export `const compositionConfig = { ... }` with literal values.',
    ]);
  });

  it('lifts only the config rule for a template', () => {
    const errors = lintShotSource([], [], { requireCompositionConfig: false }).errors;
    expect(errors).toEqual(['The composition must have a default export (its component).']);
  });
});
