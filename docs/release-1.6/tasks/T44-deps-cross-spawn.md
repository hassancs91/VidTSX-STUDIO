# T44: Fix the critical advisories in cross-spawn

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `cross-spawn` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `cross-spawn` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-ghv9-86vm-4v8m (critical): cross-spawn: Command injection on Windows when spawning batch files
- GHSA-m6qr-m48x-3xhh (high): cross-spawn: Argument injection on Windows via backslashes before a double quote

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `cross-spawn`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `cross-spawn`, exercise that path in the running app as well.

## Needs from you
None
