# T52: Fix the high advisories in app-builder-lib

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `app-builder-lib` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `app-builder-lib` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-7g7r-gx96-252g (high): electron-updater: Uncontrolled search path elements within `AppImage` built by `app-builder-lib`

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `app-builder-lib`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `app-builder-lib`, exercise that path in the running app as well.

## Needs from you
None
