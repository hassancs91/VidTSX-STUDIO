// `pnpm run check:smoke`: builds the app with the values from `.env.example`
// (never the real `.env`), then runs the Playwright smoke test against the
// build. The test starts its own copy of the app on a throwaway profile.
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readEnvFile } from './env-file.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const example = readEnvFile(join(ROOT, '.env.example'));

const env = { ...process.env, ...example };
delete env.ELECTRON_RUN_AS_NODE;
// The renderer build needs a big heap (same value as the release workflow).
env.NODE_OPTIONS = `${env.NODE_OPTIONS ?? ''} --max-old-space-size=8192`.trim();

function run(label, cmd) {
  console.log(`smoke: ${label}`);
  const res = spawnSync(cmd, { cwd: ROOT, env, stdio: 'inherit', shell: true });
  if (res.status !== 0) {
    console.error(`smoke: ${label} failed (exit ${res.status})`);
    process.exit(1);
  }
}

if (!process.argv.includes('--no-build')) {
  run('build vendor bundles', 'node scripts/build-vendor.mjs');
  run('build the app', 'pnpm exec electron-vite build');
}
run('start the app and load its main page', 'pnpm exec playwright test');
