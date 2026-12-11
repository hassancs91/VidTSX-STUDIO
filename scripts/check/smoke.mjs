// `pnpm run check:smoke`: builds the app with the values from `.env.example`
// (never the real `.env`), then runs the Playwright smoke test against the
// build. The test starts its own copy of the app on a throwaway profile.
// Vite reads `.env` by itself: the build is pointed at an empty folder for its
// `.env` files (VIDTSX_ENV_DIR, electron.vite.config.mjs), so only the values
// passed here reach it.
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnvFile } from './env-file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const example = readEnvFile(join(ROOT, '.env.example'));

const noEnvFiles = mkdtempSync(join(tmpdir(), 'vidtsx-smoke-env-'));
const env = { ...process.env, ...example, VIDTSX_ENV_DIR: noEnvFiles };
delete env.ELECTRON_RUN_AS_NODE;
// The renderer build needs a big heap (same value as the release workflow).
env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --max-old-space-size=8192`.trim();

function run(label, cmd) {
  console.log(`smoke: ${label}`);
  const res = spawnSync(cmd, { cwd: ROOT, env, stdio: 'inherit', shell: true });
  if (res.status !== 0) {
    console.error(`smoke: ${label} failed (exit ${res.status})`);
    rmSync(noEnvFiles, { recursive: true, force: true });
    process.exit(1);
  }
}

if (!process.argv.includes('--no-build')) {
  run('build vendor bundles', 'node scripts/build-vendor.mjs');
  run('build the app', 'pnpm exec electron-vite build');
}
rmSync(noEnvFiles, { recursive: true, force: true });
run('start the app and load its main page', 'pnpm exec playwright test');
