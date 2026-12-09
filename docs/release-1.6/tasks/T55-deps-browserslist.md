# T55: Fix the high advisories in browserslist

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `browserslist` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `browserslist` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-73wf-gq98-2v4g (high): Browserslist: Uncaught crash / prototype write via untrusted browserslist-stats.json custom stats (normalizeStats)
- GHSA-c83g-rgw3-j3cx (high): Browserslist: Unbounded memory growth (no cache eviction) via distinct query results, leading to eventual OOM

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `browserslist`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `browserslist`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- lockfile browserslist 4.28.1 -> 4.29.6 (+ caniuse-lite etc.). Commit f31490fe.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
