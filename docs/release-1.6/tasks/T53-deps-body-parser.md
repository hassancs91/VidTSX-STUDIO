# T53: Fix the high advisories in body-parser

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `body-parser` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via express@4.22.3. Move `body-parser` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-27r3-jxmh-p828 (high): body-parser vulnerable to Denial of Service via trailing bytes after a compressed request body

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `body-parser`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `body-parser`, exercise that path in the running app as well.

## Needs from you
None
