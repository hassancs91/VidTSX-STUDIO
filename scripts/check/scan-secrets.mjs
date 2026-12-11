// `pnpm run check:secrets`: scans the tracked files and HEAD's whole git history
// for keys and passwords (secretlint, recommended rules). Fails on any finding
// that is not on secret-allowlist.json. Output never shows a secret's value,
// and real env files are never opened.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { historyBlobs, trackedFiles } from './git-sources.mjs';
import { findSecrets, splitSecretFindings } from './secret-lint.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = join(here, '..', '..');
const allowlist = JSON.parse(readFileSync(join(here, 'secret-allowlist.json'), 'utf-8')).ignore;

const started = Date.now();
const tracked = trackedFiles(ROOT);
const history = historyBlobs(ROOT, 'HEAD');
const findings = await findSecrets([...tracked, ...history]);
const { blocking, ignored } = splitSecretFindings(findings, allowlist);

for (const f of ignored) console.log(`ignored  ${f.ruleId}  ${f.label}:${f.line}  (allowlisted)`);
for (const f of blocking) console.log(`FOUND    ${f.ruleId}  ${f.label}:${f.line}  ${f.message}`);
console.log(
  `secret scan: ${tracked.length} tracked files + ${history.length} history versions in ${Math.round((Date.now() - started) / 1000)}s; ` +
    `${blocking.length} finding(s), ${ignored.length} allowlisted`,
);
process.exit(blocking.length === 0 ? 0 : 1);
