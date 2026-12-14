// Reading a source's imports never opens another file: run from a folder full
// of files that match the computed paths, the answer is the same as from an
// empty one. Each run is its own process, because esbuild keeps the folder the
// process was started in.
import { execFile } from 'node:child_process';
import { promises as fs } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import * as esbuild from 'esbuild';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const SOURCES = [
  'export const a = (n) => import(`./parts/${n}.tsx`);',
  "export const a = (n) => require('./parts/' + n + '.js');",
  "export const a = (n) => require('../' + n + '.tsx');",
];
const SECRET = 'hunter2secret';

let root = '';
let matching = '';
let empty = '';

/** What `expression` gives for each source, in a process started in `cwd`. */
async function runIn(cwd: string, expression: string): Promise<string[]> {
  const script = `
    const { readSourceImports } = require(${JSON.stringify(path.join(root, 'reader.cjs'))});
    const esbuild = require('esbuild');
    const bundled = (contents) => esbuild.build({ stdin: { contents, loader: 'tsx' }, bundle: true, write: false, logLevel: 'silent' })
      .then((r) => r.outputFiles[0].text, (e) => e.message);
    const read = (code) => readSourceImports(code).then((r) => JSON.stringify(r.ok ? r.specifiers : String(r.cause)));
    Promise.all(${JSON.stringify(SOURCES)}.map(${expression})).then((all) => { console.log(JSON.stringify(all)); process.exit(0); });`;
  const { stdout } = await promisify(execFile)(process.execPath, ['-e', script], {
    cwd,
    env: { ...process.env, NODE_PATH: path.resolve('node_modules') },
  });
  return JSON.parse(stdout) as string[];
}

beforeAll(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'import-reader-'));
  matching = path.join(root, 'start', 'here');
  empty = path.join(root, 'empty', 'here');
  await fs.mkdir(path.join(matching, 'parts'), { recursive: true });
  await fs.mkdir(empty, { recursive: true });
  await fs.writeFile(path.join(matching, 'parts', 'card.tsx'), `export const x = '${SECRET}';`);
  await fs.writeFile(path.join(matching, 'parts', 'bad.js'), `const x = 1 ${SECRET}`);
  await fs.writeFile(path.join(root, 'start', 'beside.tsx'), `export const x = '${SECRET}';`);
  await esbuild.build({
    entryPoints: [path.resolve('src/main/services/source-import-reader.ts')],
    outfile: path.join(root, 'reader.cjs'),
    bundle: true,
    platform: 'node',
    format: 'cjs',
    external: ['esbuild', 'es-module-lexer'],
  });
}, 30_000);
afterAll(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('readSourceImports and the folder the app was started in', () => {
  it('gives the same answer in a folder that holds matching files', async () => {
    const expected = ['["./parts/*"]', '["./parts/*"]', '["../*"]'];
    expect(await runIn(matching, 'read')).toEqual(expected);
    expect(await runIn(empty, 'read')).toEqual(expected);
  }, 30_000);

  it('the files are really in reach: a bundling build of the same sources reads each of them', async () => {
    for (const text of await runIn(matching, 'bundled')) expect(text).toContain(SECRET);
  }, 30_000);
});
