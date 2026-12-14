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
    ['module.require in a module', "export const a = 1; module.require('fs');"],
    ['module.require in a file without exports', "module.require('fs'); module.exports = 1;"],
    ['a require inside JSX', "export const a = <p>{require('fs')}</p>;"],
  ])('finds %s', async (_label, code) => {
    expect(await specifiers(code)).toEqual(['fs']);
  });

  it('lists both paths of a conditional, and skips code that can never run', async () => {
    expect(await specifiers("require(a ? 'x' : b ? 'y' : 'z'); import(a ? 'p' : 'q');")).toEqual(['x', 'y', 'z', 'p', 'q']);
    expect(await specifiers("require(a ? 'fs' : 'fs')")).toEqual(['fs', 'fs']);
    expect(await specifiers("if (false) require('fs'); true ? 1 : require('fs');")).toEqual([]);
  });

  it.each([
    ['a constant in a component', "export default function A() { const DEBUG = false; return <div>{DEBUG ? require('fs') : null}</div>; }"],
    ['a constant at the top of the file', "const DEBUG = false; export const a = () => DEBUG && import('fs');"],
    ['a constant text', "const m = 'a'; if (m === 'b') require('fs');"],
    ['a constant number', "const N = 3; if (N > 5) require('fs');"],
    ['a break', "a: { break a; require('fs'); }"],
    ['a function nobody calls', "(() => { require('fs') });"],
    ['a return', "function f() { return 1; require('fs'); }"],
  ])('finds an import the render bundle follows behind %s', async (_label, code) => {
    expect(await specifiers(code)).toEqual(['fs']);
  });

  it('lists a path joined from constant strings once', async () => {
    expect(await specifiers("require('f' + 's'); import(`f${'s'}`);")).toEqual(['fs']);
    expect(await specifiers("export const a = 1; require(`f${'s'}`);")).toEqual(['fs']);
  });

  it('answers for thousands of require() calls on one long line', async () => {
    const found = await specifiers("require('react');".repeat(20_000));
    expect(new Set(found)).toEqual(new Set(['react']));
    expect(await specifiers("import 'remotion';")).toEqual(['remotion']);
  }, 30_000);

  it.each([
    ['import() with ${}', 'import(`./parts/${n}.tsx`)', './parts/*'],
    ['import() with +', "import('./parts/' + n)", './parts/*'],
    ['require() with +', "require('./img/' + n + '.png')", './img/*'],
    ['a parent folder', "require('../' + n)", '../*'],
    ['many parent folders', 'import(`../../../../../../${n}`)', '../../../../../../*'],
    ['concat()', "require('./img/'.concat(n))", './img/*'],
    ['a comment before the path', "import(/* it's ( here */ './parts/' + n)", './parts/*'],
    ['one side of a conditional', "require(a ? './img/' + n : './b')", './img/*'],
    ['an absolute path', "require('/img/' + n)", '/img/*'],
    ['a drive path', "require('C:\\\\img\\\\' + n)", 'C:\\img\\*'],
  ])('lists a computed file path with a star: %s', async (_label, code, expected) => {
    expect((await specifiers(`export const a = (n) => ${code};`))[0]).toBe(expected);
  });

  it('does not guess a computed name that is not a file path', async () => {
    expect(await specifiers("require('three/' + n); import(`${n}/a`); require(n); require(); require(...n);")).toEqual([]);
  });

  it('drops type-only imports, which are gone before anything loads', async () => {
    expect(await specifiers("import type { A } from 'three'; export type B = A;")).toEqual([]);
  });

  it('reports a source that does not parse as a failure', async () => {
    expect((await readSourceImports('const = 1;')).ok).toBe(false);
  });
});
