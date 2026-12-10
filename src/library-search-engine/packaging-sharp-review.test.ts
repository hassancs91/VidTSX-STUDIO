// Review T05 (worker 15, GPU machine 2026-12-06) -> fix task T83.
// `electron-builder --win` failed in afterPack: "node_modules/sharp/lib/index.js is
// missing from app.asar". sharp 0.35.6 (T69's override) has no lib/index.js any
// more (its main is ./dist/index.cjs), so every packaged build, including the
// release workflow, stopped before the installer was made. Fixed by T83: the check
// now requires sharp's dist/ entry files, pinned here to the installed package.
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs build script without type declarations
import { REQUIRED_IN_ASAR, embeddingRuntimeProblems } from '../../scripts/embedding-runtime-check.mjs';

const root = path.resolve(__dirname, '..', '..');

describe('after-pack embedding check matches the installed packages (review T05)', () => {
  it('every file the after-pack check requires exists in node_modules', () => {
    const missing = (REQUIRED_IN_ASAR as string[]).filter((rel) => !fs.existsSync(path.join(root, rel)));
    expect(missing).toEqual([]);
  });

  it("requires the installed sharp's own entry files (main and the ESM import)", () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/sharp/package.json'), 'utf-8')) as {
      main?: string;
      exports?: { '.'?: { import?: { default?: string } } };
    };
    const entries = [pkg.main, pkg.exports?.['.']?.import?.default].filter((e): e is string => typeof e === 'string');
    expect(entries.length).toBe(2);
    for (const entry of entries) {
      expect(REQUIRED_IN_ASAR as string[]).toContain(path.posix.join('node_modules/sharp', entry));
    }
  });

  it('fails the check when sharp is left out of the asar', () => {
    const unpacked = [
      'node_modules/onnxruntime-node/bin/napi-v6/win32/x64/onnxruntime_binding.node',
      'node_modules/@img/sharp-win32-x64/lib/sharp-win32-x64.node',
    ];
    const asarFiles = [...(REQUIRED_IN_ASAR as string[]), ...unpacked].filter((f) => !f.startsWith('node_modules/sharp/'));
    const problems = embeddingRuntimeProblems({ asarFiles, unpackedFiles: unpacked, platform: 'win32', arch: 'x64' }) as string[];
    expect(problems).toContain('node_modules/sharp/dist/index.mjs is missing from app.asar');
    expect(problems.length).toBe(3);
  });
});
