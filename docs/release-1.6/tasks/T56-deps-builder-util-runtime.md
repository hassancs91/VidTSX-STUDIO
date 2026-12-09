# T56: Fix the high advisories in builder-util-runtime

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `builder-util-runtime` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `builder-util-runtime` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-p2f4-r6v6-j797 (high): electron-updater: Cross-origin redirect leaks `PRIVATE-TOKEN` and mixed-case `Authorization` credentials in `builder-util-runtime`

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `builder-util-runtime`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `builder-util-runtime`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- fixed by T52's electron-builder 26.18.0 (builder-util-runtime 9.7.0 everywhere); id removed. Commit 81dcaabd.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
