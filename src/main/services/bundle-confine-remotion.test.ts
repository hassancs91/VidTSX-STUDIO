// T122: the real render bundler (Remotion's bundle() with the app's webpack
// override) confines door source. A clean source still bundles (Remotion's
// own files all come from the app's node_modules); a source that reaches a
// file outside fails plainly, and that file is not in the bundle. The check
// in source-imports.ts refuses these sources before they are stored; this test
// skips it on purpose, to prove the bundle holds on its own.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { bundle } from '@remotion/bundler';
import { makeWebpackOverride } from './bundle-webpack-override';

const appRoot = path.resolve(__dirname, '..', '..', '..');
let dir: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'bundle-confine-rem-'));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

const ROOT = [
  "import React from 'react';",
  "import { registerRoot, Composition, AbsoluteFill } from 'remotion';",
  'const Shot = () => <AbsoluteFill style={{ background: "black" }}>{String(typeof extra)}</AbsoluteFill>;',
  'const Root = () => <Composition id="shot" component={Shot} width={64} height={64} fps={30} durationInFrames={10} />;',
  'registerRoot(Root);',
].join('\n');

async function bundleSource(name: string, firstLine: string): Promise<{ ok: true; text: string } | { ok: false; error: string }> {
  const entry = path.join(dir, `${name}.tsx`);
  writeFileSync(entry, `${firstLine}\n${ROOT}\n`);
  const outDir = path.join(dir, `out-${name}`);
  try {
    await bundle({
      entryPoint: entry,
      outDir,
      rootDir: appRoot,
      enableCaching: false,
      webpackOverride: makeWebpackOverride({ appPath: appRoot, confine: { files: [entry], packageRoots: [appRoot] } }),
    });
    const text = readdirSync(outDir)
      .filter((f) => f.endsWith('.js'))
      .map((f) => readFileSync(path.join(outDir, f), 'utf8'))
      .join('\n');
    return { ok: true, text };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

describe('a confined Remotion bundle (T122)', () => {
  it('bundles a clean source that uses shipped packages', async () => {
    const r = await bundleSource('clean', "import chroma from 'chroma-js'; const extra = chroma('red').hex();");
    expect(r.ok ? 'ok' : r.error).toBe('ok');
  }, 120_000);

  it('fails plainly when the source reaches a file outside, and inlines nothing', async () => {
    const secret = path.join(appRoot, 'package.json');
    expect(existsSync(secret)).toBe(true);
    const r = await bundleSource('climb', "import extra from 'world-atlas/../../package.json';");
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('the bundle reached "package.json"');
    expect(existsSync(path.join(dir, 'out-climb', 'bundle.js')) && readFileSync(path.join(dir, 'out-climb', 'bundle.js'), 'utf8').includes('"check:smoke"')).toBe(false);
  }, 120_000);
});
