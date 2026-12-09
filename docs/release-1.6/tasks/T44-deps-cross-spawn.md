# T44: Fix the critical advisories in cross-spawn

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `cross-spawn` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `cross-spawn` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-ghv9-86vm-4v8m (critical): cross-spawn: Command injection on Windows when spawning batch files
- GHSA-m6qr-m48x-3xhh (high): cross-spawn: Argument injection on Windows via backslashes before a double quote
- GHSA-w3gc-668g-rf8f (high, published after T00; not allowlisted, so `npm run check` fails until fixed): cross-spawn: Command injection on Windows when the command is not a plain program name or path

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `cross-spawn`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `cross-spawn`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 3, 2026-12-05)
- `overrides: { "cross-spawn": "7.1.2" }` in package.json; all 7 copies (all transitive) resolve to 7.1.2. Commit 12ae6320.
- The two ids left audit-allowlist.json and CLAUDE.md; GHSA-w3gc-668g-rf8f no longer reported.
- `npm run check` (after T48's partial commit): types, unit tests (7197 passed), secret scan and the smoke test PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48), nothing for cross-spawn.
