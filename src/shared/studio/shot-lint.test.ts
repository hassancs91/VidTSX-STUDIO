import { describe, expect, it } from 'vitest';
import { lintShotSource } from './shot-lint';

// The rules alone. The whole check (reading the imports, then these rules) is
// tested in main/services/source-lint.test.ts.
const BODY = `export const compositionConfig = { fps: 30 };\nexport default function Shot() { return null; }\n`;

describe('lintShotSource', () => {
  it('judges the specifiers it is given, never the text', () => {
    expect(lintShotSource(`import x from 'three';\n${BODY}`, ['react', 'remotion', '@vidtsx/kit'])).toEqual({ ok: true, errors: [] });
    expect(lintShotSource(BODY, ['three']).errors[0]).toContain('Import "three" is not allowed');
    expect(lintShotSource(BODY, ['./y', '/z', 'C:/abs']).errors).toHaveLength(3);
  });

  it('lifts only the config rule for a template', () => {
    const errors = lintShotSource('', [], { requireCompositionConfig: false }).errors;
    expect(errors).toEqual(['The composition must have a default export (its component).']);
  });
});
