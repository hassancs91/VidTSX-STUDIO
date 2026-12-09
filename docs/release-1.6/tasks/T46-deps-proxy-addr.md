# T46: Fix the critical advisories in proxy-addr

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `proxy-addr` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `proxy-addr` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-jqcg-44mw-7w3h (critical): proxy-addr vulnerable to IP spoofing via IPv4-mapped IPv6 trust subnet

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `proxy-addr`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `proxy-addr`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides proxy-addr 2.0.8 (express 4 and 5). Commit e7f6063b.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
