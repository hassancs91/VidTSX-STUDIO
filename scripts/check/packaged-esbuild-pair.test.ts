// 1.5.4 (from release-1.6 T140): in the packaged 1.5.3 build every esbuild call
// of the main process failed with 'Host version "0.25.0" does not match binary
// version "0.28.1"', so TSX Creator's preview showed "The service is no longer
// running". Cause: the app shipped esbuild 0.25.0 for main and 0.28.1 under
// @remotion/bundler; electron-builder hoists Remotion's binary to
// node_modules/@esbuild/win32-x64, and the main bundle's banner points
// ESBUILD_BINARY_PATH at that path by name. This test reads the shipped
// (non-dev) packages from pnpm-lock.yaml: exactly one esbuild version ships,
// and @esbuild/win32-x64 has that version. after-pack-check.cjs checks the real package.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
// Plain .mjs check script (not part of the tsc projects).
import { readPnpmLock, shippedVersions } from './pnpm-lock-shipped.mjs';

const ROOT = resolve(__dirname, '..', '..');

function shippedBinaryMismatches(lockText: string): string[] {
  const lock = readPnpmLock(lockText);
  const host: string[] = shippedVersions(lock, 'esbuild');
  const binary: string[] = shippedVersions(lock, '@esbuild/win32-x64');
  if (host.length === 1 && binary.length === 1 && binary[0] === host[0]) return [];
  return [`esbuild@${host.join('+')}`, `@esbuild/win32-x64@${binary.join('+')}`];
}

describe('the packaged esbuild binary matches the esbuild main loads', () => {
  it('one esbuild version ships and its @esbuild/win32-x64 has the same version', () => {
    const text = readFileSync(join(ROOT, 'pnpm-lock.yaml'), 'utf8');
    expect(shippedVersions(readPnpmLock(text), 'esbuild')).toEqual(['0.28.1']);
    expect(shippedBinaryMismatches(text)).toEqual([]);
  });

  it('flags the 1.5.3 pair (0.25.0 JS with a second 0.28.1 binary under @remotion/bundler)', () => {
    const text = [
      'importers:',
      '',
      '  .:',
      '    dependencies:',
      '      esbuild:',
      '        specifier: 0.25.0',
      '        version: 0.25.0',
      "      '@remotion/bundler':",
      '        specifier: 4.0.0',
      '        version: 4.0.0',
      '    devDependencies:',
      '      vite:',
      '        specifier: 7.0.0',
      '        version: 7.0.0',
      '',
      'snapshots:',
      '',
      "  '@esbuild/win32-x64@0.25.0':",
      '    optional: true',
      '',
      "  '@esbuild/win32-x64@0.28.1':",
      '    optional: true',
      '',
      "  '@esbuild/win32-x64@0.21.0':",
      '    optional: true',
      '',
      "  '@remotion/bundler@4.0.0':",
      '    dependencies:',
      '      esbuild: 0.28.1',
      '',
      '  esbuild@0.21.0:',
      '    optionalDependencies:',
      "      '@esbuild/win32-x64': 0.21.0",
      '',
      '  esbuild@0.25.0:',
      '    optionalDependencies:',
      "      '@esbuild/win32-x64': 0.25.0",
      '',
      '  esbuild@0.28.1:',
      '    optionalDependencies:',
      "      '@esbuild/win32-x64': 0.28.1",
      '',
      '  vite@7.0.0:',
      '    dependencies:',
      '      esbuild: 0.21.0',
      '',
    ].join('\n');
    // vite's esbuild 0.21.0 is dev-only and never ships, so it is not reported.
    expect(shippedBinaryMismatches(text)).toEqual(['esbuild@0.25.0+0.28.1', '@esbuild/win32-x64@0.25.0+0.28.1']);
  });

  it('refuses a file that is not a pnpm lockfile', () => {
    expect(() => readPnpmLock('{"lockfileVersion": 3}')).toThrow(/snapshots/);
  });
});
