# T61: Fix the high advisories in fast-uri

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 8 serious advisories in `fast-uri` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `fast-uri` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-4c8g-83qw-93j6 (high): fast-uri vulnerable to host confusion via failed IDN canonicalization
- GHSA-7p8r-x3mc-p8w7 (high): fast-uri vulnerable to host confusion via backslash authority introducer
- GHSA-f65p-4m7j-42xc (high): fast-uri vulnerable to server-side request forgery via malformed IPv6 normalization
- GHSA-jqff-g426-hqxp (high): fast-uri vulnerable to host confusion via percent-encoded scheme normalization
- GHSA-q3j6-qgpj-74h6 (high): fast-uri vulnerable to path traversal via percent-encoded dot segments
- GHSA-qw65-cvwx-89v3 (high): fast-uri vulnerable to authority injection via an unvalidated port in serialize
- GHSA-v2hh-gcrm-f6hx (high): fast-uri vulnerable to host confusion via literal backslash authority delimiter
- GHSA-v39h-62p7-jpjc (high): fast-uri vulnerable to host confusion via percent-encoded authority delimiters

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `fast-uri`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `fast-uri`, exercise that path in the running app as well.

## Needs from you
None
