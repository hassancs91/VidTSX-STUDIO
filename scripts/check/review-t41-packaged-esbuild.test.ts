// Review T41 (worker 57), finding T140: in the PACKAGED build every esbuild call
// of the main process fails with 'Host version "0.25.0" does not match binary
// version "0.28.1"', so a TSX source sent through the door is refused as "The
// source does not compile." (plan step 5 gate, run on dist/win-unpacked).
// Cause: the app ships two esbuild binaries of different versions (esbuild
// 0.25.0 for main, 0.28.1 nested under @remotion/bundler). electron-builder
// hoists Remotion's 0.28.1 binary to node_modules/@esbuild/win32-x64, and the
// main bundle's banner points ESBUILD_BINARY_PATH at that path by name, so
// main's esbuild 0.25.0 JS meets a 0.28.1 binary. This test reads the shipped
// (non-dev) packages from pnpm-lock.yaml: every packaged @esbuild/win32-x64 must
// have esbuild's own version, or the binary main is pointed at can be the
// wrong one. Fixed by T140 (esbuild pinned to Remotion's 0.28.1: one version ships).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
// Plain .mjs check script (not part of the tsc projects).
import { readPnpmLock, shippedVersions } from './pnpm-lock-shipped.mjs';

const ROOT = resolve(__dirname, '..', '..');

describe('review T41: the packaged esbuild binary matches the esbuild main loads', () => {
  it('every shipped @esbuild/win32-x64 has the version of the shipped esbuild package', () => {
    const lock = readPnpmLock(readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8'));
    const host: string[] = shippedVersions(lock, 'esbuild');
    const shipped: string[] = shippedVersions(lock, '@esbuild/win32-x64');
    expect(host).toHaveLength(1);
    expect(shipped.length).toBeGreaterThan(0);
    expect(shipped.filter((v) => v !== host[0])).toEqual([]);
  });
});
