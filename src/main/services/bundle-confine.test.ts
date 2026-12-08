// T122: a confined bundle reads only its own files and the app's packages.
// Runs real webpack over entries that try every way to reach a file outside.

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import webpack from 'webpack';
import { BundleConfinePlugin, confinedPathAllowed, type BundleConfine } from './bundle-confine';

let dir: string;
let app: string;
beforeAll(() => {
  dir = mkdtempSync(path.join(os.tmpdir(), 'bundle-confine-'));
  app = path.join(dir, 'app');
  mkdirSync(path.join(app, 'node_modules', 'pkg'), { recursive: true });
  writeFileSync(path.join(app, 'node_modules', 'pkg', 'package.json'), '{"name":"pkg","main":"index.js"}');
  writeFileSync(path.join(app, 'node_modules', 'pkg', 'index.js'), 'module.exports = 42;');
  writeFileSync(path.join(app, 'package.json'), '{"name":"app-secret"}');
  mkdirSync(path.join(dir, 'outside'), { recursive: true });
  writeFileSync(path.join(dir, 'outside', 'secret.json'), '{"secret":"do-not-read"}');
  writeFileSync(path.join(dir, 'outside', 'me.png'), 'png');
  mkdirSync(path.join(dir, 'sources'), { recursive: true });
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));

async function bundleEntry(name: string, code: string): Promise<{ ok: boolean; errors: string; output: string }> {
  const entry = path.join(dir, 'sources', `${name}.js`);
  writeFileSync(entry, code);
  const confine: BundleConfine = { files: [entry], packageRoots: [app] };
  const outDir = path.join(dir, 'out', name);
  const compiler = webpack({
    mode: 'production',
    context: path.join(dir, 'sources'),
    entry,
    output: { path: outDir },
    resolve: { modules: [path.join(app, 'node_modules'), 'node_modules'] },
    module: { rules: [{ test: /\.png$/, type: 'asset/inline' }] },
    plugins: [new BundleConfinePlugin(confine)],
  });
  const stats = await new Promise<webpack.Stats>((resolve, reject) => compiler.run((err, s) => (err || !s ? reject(err) : resolve(s))));
  await new Promise<void>((resolve) => compiler.close(() => resolve()));
  const info = stats.toJson({ errors: true, assets: true });
  const errors = (info.errors ?? []).map((e) => e.message).join('\n');
  let output = '';
  try {
    output = readFileSync(path.join(outDir, 'main.js'), 'utf8');
  } catch {
    output = '';
  }
  return { ok: !stats.hasErrors(), errors, output };
}

describe('BundleConfinePlugin (T122)', () => {
  it('bundles a source that uses only an app package', async () => {
    const r = await bundleEntry('clean', "const v = require('pkg'); console.log(v);");
    expect(r.errors).toBe('');
    expect(r.ok).toBe(true);
  });

  it('refuses a package subpath that climbs out of node_modules', async () => {
    const r = await bundleEntry('climb', "const p = require('pkg/../../package.json'); console.log(p);");
    expect(r.ok).toBe(false);
    expect(r.errors).toContain('the bundle reached "package.json"');
    expect(r.output).not.toContain('app-secret');
  });

  it('refuses a relative file, an AMD dependency and a new URL asset', async () => {
    for (const [name, code] of [
      ['relative', "import s from '../outside/secret.json'; console.log(s);"],
      ['amd', "define(['../outside/secret.json'], function (s) { console.log(s); });"],
      ['url', "console.log(new URL('../outside/me.png', import.meta.url).href);"],
    ]) {
      const r = await bundleEntry(name, code);
      expect(r.ok, name).toBe(false);
      expect(r.errors, name).toMatch(/the bundle reached "(secret\.json|me\.png)"/);
      expect(r.output, name).not.toContain('do-not-read');
    }
  });

  it('refuses folder scans: require.context and an expression require', async () => {
    const ctx = await bundleEntry('ctx', `const all = require.context(${JSON.stringify(path.join(dir, 'outside'))}, true, /\\.json$/); console.log(all.keys());`);
    expect(ctx.ok).toBe(false);
    expect(ctx.errors).toContain('the bundle reached "outside"');
    const expr = await bundleEntry('expr', "const n = String(Date.now()); console.log(require('./' + n));");
    expect(expr.ok).toBe(false);
    expect(expr.errors).toContain('the bundle reached "sources"');
  });
});

describe.runIf(process.platform === 'win32')('confinedPathAllowed', () => {
  const confine: BundleConfine = { files: ['C:\\Data\\door-sources\\a.tsx'], packageRoots: ['C:\\App\\resources\\app.asar'] };
  const allowed = (p: string) => confinedPathAllowed(p, confine, 'win32');
  it('allows the listed files and packages under a package root, in any case', () => {
    expect(allowed('c:\\data\\DOOR-SOURCES\\a.tsx')).toBe(true);
    expect(allowed('C:/Data/door-sources/a.tsx')).toBe(true);
    expect(allowed('C:\\App\\resources\\app.asar\\node_modules\\react\\index.js')).toBe(true);
    expect(allowed('C:\\App\\resources\\app.asar\\node_modules\\a\\node_modules\\b\\x.js')).toBe(true);
  });
  it('refuses other files, app source, look-alike roots and other node_modules', () => {
    expect(allowed('C:\\Data\\door-sources\\b.tsx')).toBe(false);
    expect(allowed('C:\\App\\resources\\app.asar\\src\\shared\\x.ts')).toBe(false);
    expect(allowed('C:\\App\\resources\\app.asar-evil\\node_modules\\x.js')).toBe(false);
    expect(allowed('C:\\Users\\me\\node_modules\\x\\secret.json')).toBe(false);
    expect(allowed('C:\\App\\resources\\app.asar\\package.json')).toBe(false);
    expect(allowed('C:\\App\\resources\\app.asar\\node_modules\\..\\package.json')).toBe(false);
  });
});
