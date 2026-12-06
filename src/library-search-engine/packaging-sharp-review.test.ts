// Review T05 (worker 15, GPU machine 2026-12-06) -> fix task T83.
// `electron-builder --win` failed in afterPack: "node_modules/sharp/lib/index.js is
// missing from app.asar". sharp 0.35.6 (T69's override) has no lib/index.js any
// more (its main is ./dist/index.cjs), so every packaged build, including the
// release workflow, stops before the installer is made.
import fs from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
// @ts-expect-error -- plain .mjs build script without type declarations
import { REQUIRED_IN_ASAR } from '../../scripts/embedding-runtime-check.mjs';

const root = path.resolve(__dirname, '..', '..');

describe('after-pack embedding check matches the installed packages (review T05)', () => {
  // Expected failure until T83: the check names a sharp file that sharp 0.35 does not ship.
  it.fails('every file the after-pack check requires exists in node_modules', () => {
    const missing = (REQUIRED_IN_ASAR as string[]).filter((rel) => !fs.existsSync(path.join(root, rel)));
    expect(missing).toEqual([]);
  });

  it('sharp is installed (so the check above fails for the right reason)', () => {
    const pkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules/sharp/package.json'), 'utf-8')) as { main?: string };
    expect(fs.existsSync(path.join(root, 'node_modules/sharp', pkg.main ?? 'missing'))).toBe(true);
  });
});
