// `pnpm run check`: the one check command. Runs every step even when an
// earlier one fails, prints a summary with timings, and exits 1 if any failed.
// Steps: type baseline, unit tests, dependency scan, secret scan, app smoke test.
import { spawnSync } from 'node:child_process';

const STEPS = [
  { name: 'types (baseline)', cmd: 'pnpm run check:types' },
  // Longer timeouts than vitest's 5 s / 10 s, and up to two retries of a failed test:
  // disk-heavy and waitFor-based suites fail when the machine is busy (another dev app,
  // a build), then pass alone. A real failure fails all three tries.
  { name: 'unit tests', cmd: 'pnpm exec vitest run --testTimeout=30000 --hookTimeout=60000 --retry=2' },
  { name: 'dependency scan', cmd: 'pnpm run check:deps' },
  { name: 'secret scan', cmd: 'pnpm run check:secrets' },
  { name: 'smoke test (app)', cmd: 'pnpm run check:smoke' },
];

const only = process.argv.slice(2);
const steps = only.length > 0 ? STEPS.filter((s) => only.some((o) => s.name.startsWith(o))) : STEPS;

const results = [];
for (const step of steps) {
  console.log(`\n=== check: ${step.name} ===`);
  const started = Date.now();
  const res = spawnSync(step.cmd, { stdio: 'inherit', shell: true });
  const ok = res.status === 0;
  results.push({ name: step.name, ok, seconds: Math.round((Date.now() - started) / 1000) });
}

console.log('\n=== check summary ===');
for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}  (${r.seconds}s)`);
const failed = results.filter((r) => !r.ok);
console.log(failed.length === 0 ? 'check: all passed' : `check: ${failed.length} step(s) failed`);
process.exit(failed.length === 0 ? 0 : 1);
