import { describe, expect, it } from 'vitest';
import { readSourceImports } from './source-import-reader';

async function specifiers(code: string): Promise<string[]> {
  const read = await readSourceImports(code);
  if (!read.ok) throw read.cause;
  return read.specifiers;
}

describe('readSourceImports', () => {
  it('finds static, bare, re-export, dynamic, and require specifiers', async () => {
    const code = [
      `import React from 'react';`,
      `import 'side-effect';`,
      `import { Img } from "remotion";`,
      `export { thing } from './local';`,
      `const x = await import('lodash');`,
      `const y = require('fs');`,
    ].join('\n');
    expect((await specifiers(code)).sort()).toEqual(['./local', 'fs', 'lodash', 'react', 'remotion', 'side-effect']);
  });

  it('does not fire on the word import inside strings/JSX text', async () => {
    const code = `import React from 'react';\nconst label = "we import nothing here";`;
    expect(await specifiers(code)).toEqual(['react']);
  });

  it('skips a require() or import() written inside a string or a comment (a library message), keeps a real one', async () => {
    const code = [
      `console.error('DEPRECATED! migrate to: opentype.parse(require("fs").readFileSync(url), opt)');`,
      'const hint = `use import("x") instead`;',
      `// require('path') was here`,
      `const msg = "a \\" quote"; const real = require('zlib');`,
    ].join('\n');
    expect(await specifiers(code)).toEqual(['zlib']);
  });

  it('never lists the JSX runtime unless the author imports it', async () => {
    expect(await specifiers('export const a = <p {...{}} key="k">hi</p>;')).toEqual([]);
    expect(await specifiers("import { jsx } from 'react/jsx-runtime'; export const a = <p />;")).toEqual(['react/jsx-runtime']);
  });

  it.each([
    ['import(`fs`)', 'export const a = import(`fs`);'],
    ['an unused import', "import x from 'fs';"],
    ['a require in an unused function', "function f() { return require('fs'); }"],
    ['a require after a regex holding a quote', "const r = /'/; export const z = require('fs');"],
    ['a require the render bundle takes and a development build skips', "if (process.env.NODE_ENV === 'production') require('fs');"],
    ['a require inside JSX', "export const a = <p>{require('fs')}</p>;"],
  ])('finds %s', async (_label, code) => {
    expect(await specifiers(code)).toEqual(['fs']);
  });

  it('drops type-only imports, which are gone before anything loads', async () => {
    expect(await specifiers("import type { A } from 'three'; export type B = A;")).toEqual([]);
  });

  it('reports a source that does not parse as a failure', async () => {
    expect((await readSourceImports('const = 1;')).ok).toBe(false);
  });
});
