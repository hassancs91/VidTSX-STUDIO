// `pnpm run check:deps`: scans the locked packages with `pnpm audit` and fails
// on any high or critical advisory that is not on audit-allowlist.json. Every
// allowlisted id is also listed, with its reason, in CLAUDE.md.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { scanFailures, seriousAdvisories, splitByAllowlist, validateAllowlist } from './audit-filter.mjs';

const here = dirname(fileURLToPath(import.meta.url));
let allowlist;
try {
  allowlist = validateAllowlist(JSON.parse(readFileSync(join(here, 'audit-allowlist.json'), 'utf-8')).ignore);
} catch (err) {
  console.error(`dependency scan: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const res = spawnSync('pnpm audit --json', { shell: true, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 });
let report;
try {
  report = JSON.parse(res.stdout);
} catch {
  console.error('dependency scan: pnpm audit did not return JSON (is the registry reachable?)');
  console.error((res.stderr ?? '').slice(0, 2000));
  process.exit(1);
}

let findings;
try {
  findings = seriousAdvisories(report);
} catch (err) {
  console.error(`dependency scan: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
}

const split = splitByAllowlist(findings, allowlist);
for (const f of split.ignored) console.log(`ignored  ${f.severity.padEnd(8)} ${f.id}  ${f.pkg}  (allowlisted)`);
const failures = scanFailures(split);
for (const line of failures) console.log(line);
console.log(
  `dependency scan: ${split.blocking.length} serious finding(s), ${split.ignored.length} allowlisted, ${split.stale.length} stale allowlist entr${split.stale.length === 1 ? 'y' : 'ies'}`,
);
process.exit(failures.length === 0 ? 0 : 1);
