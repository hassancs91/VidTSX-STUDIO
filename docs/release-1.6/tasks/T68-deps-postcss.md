# T68: Fix the high advisories in postcss

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `postcss` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `postcss` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-6g55-p6wh-862q (high): PostCSS: Arbitrary file read and information disclosure via attacker-controlled sourceMappingURL in CSS comments
- GHSA-r28c-9q8g-f849 (high): PostCSS: Path Traversal in Previous Source Map Auto-Loading (sourceMappingURL) leads to Arbitrary .map File Disclosure

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `postcss`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `postcss`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- lockfile postcss 8.5.8 -> 8.5.34 (also lifted source-map-js to 1.3.0). Commit f2d963cb. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at ade9c4db (after T61-T70): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 22 allowlisted, secrets 0, smoke PASS. Log: .work/check-w9-a.log.
