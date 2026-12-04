// `npm run check:deps`: scans the installed packages with `npm audit` and fails
// on any high or critical advisory that is not on audit-allowlist.json. Every
// allowlisted id is also listed, with its reason, in CLAUDE.md.
import { spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { seriousAdvisories, splitByAllowlist } from './audit-filter.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const allowlist = JSON.parse(readFileSync(join(here, 'audit-allowlist.json'), 'utf-8')).ignore;

const res = spawnSync('npm audit --json', { shell: true, encoding: 'utf-8', maxBuffer: 64 * 1024 * 1024 });
let report;
try {
  report = JSON.parse(res.stdout);
} catch {
  console.error('dependency scan: npm audit did not return JSON (is the registry reachable?)');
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

const { blocking, ignored, stale } = splitByAllowlist(findings, allowlist);
for (const f of ignored) console.log(`ignored  ${f.severity.padEnd(8)} ${f.id}  ${f.pkg}  (allowlisted)`);
for (const s of stale) console.log(`note: allowlist entry ${s.id} no longer matches a finding; remove it`);
for (const f of blocking) console.log(`FOUND    ${f.severity.padEnd(8)} ${f.id}  ${f.pkg}  ${f.title}`);
console.log(`dependency scan: ${blocking.length} serious finding(s), ${ignored.length} allowlisted`);
process.exit(blocking.length === 0 ? 0 : 1);
