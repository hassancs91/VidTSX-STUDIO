import { describe, expect, it } from 'vitest';
import { classifyShotImport, deriveImportName, describeImportFailure } from './shot-import';

const EXPORTS = ['default', 'compositionConfig'];

// P3 part 8 (D10): what reaches the classification is what the bundler could not fix.
describe('classifyShotImport', () => {
  it('lists the packages and offers Convert for a single file that compiles (tone, gsap, three alike)', () => {
    const result = classifyShotImport(['tone', 'gsap', 'three', '@remotion/google-fonts/Inter'], EXPORTS);
    expect(result).toEqual({
      packages: ['tone', 'gsap', 'three', '@remotion/google-fonts/Inter'],
      localFiles: [],
      otherErrors: [],
      syntaxError: false,
      canConform: true,
    });
  });

  it('de-duplicates repeated specifiers', () => {
    const result = classifyShotImport(['@remotion/shapes', '@remotion/shapes', 'chroma-js', 'three'], EXPORTS);
    expect(result.packages).toEqual(['@remotion/shapes', 'chroma-js', 'three']);
  });

  it("passes remotion's own subpaths like the shot lint (A3), and still lists any other remotion/ path", () => {
    const result = classifyShotImport(['remotion/no-react', 'remotion/version', 'remotion/foo', 'remotion/dist/cjs/index.js'], EXPORTS);
    expect(result.packages).toEqual(['remotion/foo', 'remotion/dist/cjs/index.js']);
    expect(result.localFiles).toEqual([]);
    expect(result.otherErrors).toEqual([]);
    expect(classifyShotImport(['remotion/no-react', 'remotion/version'], EXPORTS).packages).toEqual([]);
  });

  it('keeps a source that imports local files manual: Convert edits one file', () => {
    const result = classifyShotImport(['./helpers', 'gsap', 'C:/abs/thing'], EXPORTS);
    expect(result.localFiles).toEqual(['./helpers', 'C:/abs/thing']);
    expect(result.packages).toEqual(['gsap']);
    expect(result.canConform).toBe(false);
  });

  it('offers Convert for a missing compositionConfig or default export (the builder writes them)', () => {
    const result = classifyShotImport(['gsap', 'react'], ['default']);
    expect(result.otherErrors).toHaveLength(1);
    expect(result.otherErrors[0]).toContain('compositionConfig');
    expect(result.canConform).toBe(true);
  });

  it('never offers Convert for a syntax error', () => {
    const result = classifyShotImport(['gsap'], EXPORTS, { syntaxError: true });
    expect(result).toMatchObject({ syntaxError: true, otherErrors: [], canConform: false });
  });
});

describe('describeImportFailure', () => {
  it('names the bundler reason and offers Convert, saying it is a paid builder run', () => {
    const classification = classifyShotImport(['tone'], EXPORTS);
    const message = describeImportFailure(classification, 'gate error', 'Package "tone" is not available to shots (allowed: …).');
    expect(message).toContain('Package "tone" is not available to shots');
    expect(message).toContain('Convert for Studio');
    expect(message).toContain('paid');
  });

  it('explains local files instead of offering Convert', () => {
    const classification = classifyShotImport(['./helpers', 'gsap'], EXPORTS);
    const message = describeImportFailure(classification, 'gate error', 'Package "gsap" is refused');
    expect(message).toContain('./helpers');
    expect(message).not.toContain('Convert for Studio" has');
  });

  it('a syntax error shows the compiler error as is', () => {
    const classification = classifyShotImport([], EXPORTS, { syntaxError: true });
    expect(describeImportFailure(classification, 'Unexpected token', 'esbuild: Unexpected token')).toBe('Unexpected token');
  });
});

describe('deriveImportName', () => {
  it('borrows the folder name for a Creator version file', () => {
    expect(deriveImportName('C:/users/x/projects/spinning-logo/v3.tsx')).toBe('spinning-logo');
    expect(deriveImportName('C:\\users\\x\\projects\\spinning-logo\\v12.tsx')).toBe('spinning-logo');
  });

  it('uses the file name for any other source', () => {
    expect(deriveImportName('C:/downloads/my-intro.tsx')).toBe('my-intro');
    expect(deriveImportName('/home/x/packs/neon/lower-third.tsx')).toBe('lower-third');
  });

  it('falls back rather than producing an empty name', () => {
    expect(deriveImportName('v2.tsx')).toBe('v2');
    expect(deriveImportName('')).toBe('imported-shot');
  });
});
