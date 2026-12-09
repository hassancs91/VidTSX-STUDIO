# T67: Fix the high advisories in picomatch

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `picomatch` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `picomatch` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-c2c7-rcm5-vvqj (high): Picomatch has a ReDoS vulnerability via extglob quantifiers

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `picomatch`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `picomatch`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- lockfile picomatch 4.0.3 -> 4.0.7 (vite/fdir/tinyglobby). Commit e1fefe11. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at ade9c4db (after T61-T70): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 22 allowlisted, secrets 0, smoke PASS. Log: .work/check-w9-a.log.
