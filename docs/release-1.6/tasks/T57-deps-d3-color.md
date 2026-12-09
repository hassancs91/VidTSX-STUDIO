# T57: Fix the high advisories in d3-color

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `d3-color` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `d3-color` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-36jr-mh4h-2g58 (high): d3-color vulnerable to ReDoS

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `d3-color`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `d3-color`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides d3-color 3.1.0 + d3-interpolate 3.0.1 (DECISIONS [technical]); a bundled import of d3 works. Commit 80c117da.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
