# T73: Fix the high advisories in ws

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `ws` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via @remotion/cli@4.0.548. Move `ws` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-37g9-w4hg-h9qr (high): ws: Memory exhaustion DoS via unbounded automatic pong responses
- GHSA-96hv-2xvq-fx4p (high): ws: Memory exhaustion DoS from tiny fragments and data chunks

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `ws`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `ws`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- ws 8.21.0 -> 8.23.1 via package.json overrides (Remotion 4.0.548's renderer pins ws 8.21.0 exactly; @google/genai and openai use it too). Live: TSX Creator render to MP4 through Remotion (CDP to headless Chrome over ws) in the kit's own app copy, 300 frames, h264, ffprobe OK. Commit 6631131f. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at 82ef6289 (after T72-T74): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 19 allowlisted (all tar, T75), secrets 0, smoke PASS. Log: .work/check-w9-b.log.
