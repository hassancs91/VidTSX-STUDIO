# T62: Fix the high advisories in form-data

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `form-data` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `form-data` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-hmw2-7cc7-3qxx (high): form-data: CRLF injection in form-data via unescaped multipart field names and filenames

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `form-data`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `form-data`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 6, 2026-12-05)
- Already fixed by T52's bump: the lockfile has form-data@4.0.6 and `npm audit` no longer lists the package. Worker 5 removed the ids from the allowlist and CLAUDE.md (commit 00332412, saved as "wip" after it was cut off); worker 6 confirmed `npm run check:deps` 0 serious / 47 allowlisted and `npm run check` all passed (7197 tests, smoke on Electron 42.11.18).
