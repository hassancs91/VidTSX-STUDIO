# T66: Fix the high advisories in path-to-regexp

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `path-to-regexp` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via express@4.22.3. Move `path-to-regexp` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-37ch-88jc-xwx2 (high): path-to-regexp vulnerable to Regular Expression Denial of Service via multiple route parameters
- GHSA-rhx6-c78j-4q9w (high): path-to-regexp contains a ReDoS

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `path-to-regexp`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `path-to-regexp`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 6, 2026-12-05)
- Already fixed by T53's bump: the lockfile has path-to-regexp@0.1.13+8.4.2 and `npm audit` no longer lists the package. Worker 5 removed the ids from the allowlist and CLAUDE.md (commit 00332412, saved as "wip" after it was cut off); worker 6 confirmed `npm run check:deps` 0 serious / 47 allowlisted and `npm run check` all passed (7197 tests, smoke on Electron 42.11.18).
