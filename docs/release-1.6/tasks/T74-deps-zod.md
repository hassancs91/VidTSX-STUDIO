# T74: Fix the high advisories in zod

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `zod` (a direct dependency), already present on main 33dcc9d7. Audit lists via @remotion/cli@4.0.548. Move `zod` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-mrhx-c7xc-m3w5 (high): Zod can exhaust memory while validating oversized constrained collections

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `zod`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `zod`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- zod 4.3.6 -> exact 4.6.7 (dedupes with Remotion's; agent SDK, MCP SDK accept ^4). Type gate unchanged (24/8), all agent/MCP unit tests pass, `npm ls zod` shows one copy. Commits dafed326 + 82ef6289 (CLAUDE.md known-findings line: only tar remains). Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at 82ef6289 (after T72-T74): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 19 allowlisted (all tar, T75), secrets 0, smoke PASS. Log: .work/check-w9-b.log.
