# T72: Fix the high advisories in vite

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `vite` (a direct dependency), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `vite` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-587h-7wmj-h5pm (high): launch-editor: `fs.existsSync()` existence check can be bypassed on Windows

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `vite`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `vite`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- vite ^7.3.2 (7.3.2 installed) -> exact 7.3.8 in package.json (newest 7.x; electron-vite 5 and @tailwindcss/vite 4.2.1 accept ^7, so no vite 8 jump). electron-vite build ran clean inside the smoke step. Commit 1364ecdf. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at 82ef6289 (after T72-T74): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 19 allowlisted (all tar, T75), secrets 0, smoke PASS. Log: .work/check-w9-b.log.
