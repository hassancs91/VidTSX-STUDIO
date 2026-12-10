// 1.5.4 (from release-1.6 T140): in the packaged 1.5.3 build every esbuild call
// of the main process failed with 'Host version "0.25.0" does not match binary
// version "0.28.1"', so TSX Creator's preview showed "The service is no longer
// running". Cause: the app shipped esbuild 0.25.0 for main and 0.28.1 under
// @remotion/bundler; electron-builder hoists Remotion's binary to
// node_modules/@esbuild/win32-x64, and the main bundle's banner points
// ESBUILD_BINARY_PATH at that path by name. This test reads the shipped
// (non-dev) tree from package-lock.json: every packaged @esbuild/win32-x64 must
// have esbuild's own version. after-pack-check.cjs checks the real package.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const ROOT = resolve(__dirname, '..', '..');

interface LockEntry { version?: string; dev?: boolean; devOptional?: boolean }

function shippedBinaryMismatches(packages: Record<string, LockEntry>): string[] {
  const host = packages['node_modules/esbuild']?.version;
  return Object.entries(packages)
    .filter(([k, v]) => k.endsWith('node_modules/@esbuild/win32-x64') && !v.dev && !v.devOptional)
    .filter(([, v]) => v.version !== host)
    .map(([k, v]) => `${k}@${v.version}`);
}

describe('the packaged esbuild binary matches the esbuild main loads', () => {
  it('every shipped @esbuild/win32-x64 has the version of the shipped esbuild package', () => {
    const lock = JSON.parse(readFileSync(join(ROOT, 'package-lock.json'), 'utf8')) as { packages: Record<string, LockEntry> };
    expect(lock.packages['node_modules/esbuild']?.version).toBe('0.28.1');
    expect(shippedBinaryMismatches(lock.packages)).toEqual([]);
  });

  it('flags the 1.5.3 pair (0.25.0 JS with a hoisted 0.28.1 binary)', () => {
    const packages: Record<string, LockEntry> = {
      'node_modules/esbuild': { version: '0.25.0' },
      'node_modules/@esbuild/win32-x64': { version: '0.25.0' },
      'node_modules/@remotion/bundler/node_modules/@esbuild/win32-x64': { version: '0.28.1' },
    };
    expect(shippedBinaryMismatches(packages)).toEqual(['node_modules/@remotion/bundler/node_modules/@esbuild/win32-x64@0.28.1']);
  });
});
