# T60: Fix the high advisories in extract-zip

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `extract-zip` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via @remotion/cli@4.0.548. Move `extract-zip` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-7pqw-9j4j-h8q3 (high): extract-zip allows arbitrary file writes through symlink archive entries
- GHSA-jmr9-qjv8-65gv (high): extract-zip unvalidated symlink path traversal

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `extract-zip`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `extract-zip`, exercise that path in the running app as well.

## Needs from you
None
