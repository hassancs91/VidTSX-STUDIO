import { describe, expect, it } from 'vitest';
import { isCreatorImport, lintCreatorImports } from './creator-imports';

describe('lintCreatorImports', () => {
  it('accepts the promised packages, subpaths included', () => {
    const specifiers = [
      'react',
      'remotion',
      'chroma-js',
      '@remotion/transitions/slide',
      '@remotion/google-fonts/Inter',
      '@react-three/postprocessing',
    ];
    expect(lintCreatorImports(specifiers)).toEqual([]);
  });

  it('rejects packages that are not installed for rendering, once each', () => {
    const errors = lintCreatorImports(['lodash', 'framer-motion', 'lodash']);
    expect(errors).toHaveLength(2);
    expect(errors[0]).toContain('"lodash"');
  });

  it('rejects relative imports and the kit (no alias on the Creator render path)', () => {
    expect(lintCreatorImports(['./a'])[0]).toContain('single file');
    expect(lintCreatorImports(['@vidtsx/kit'])).toHaveLength(1);
  });

  it('does not treat a prefix as a match', () => {
    expect(isCreatorImport('reactive-lib')).toBe(false);
    expect(isCreatorImport('react-dom')).toBe(false);
  });
});
