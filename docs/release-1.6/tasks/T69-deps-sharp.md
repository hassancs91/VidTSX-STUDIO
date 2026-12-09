# T69: Fix the high advisories in sharp

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 3 serious advisories in `sharp` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `sharp` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-f88m-g3jw-g9cj (high): sharp inherited vulnerabilities in libvips: CVE-2026-33327, CVE-2026-33328, CVE-2026-35590, CVE-2026-35591
- GHSA-rgj7-g3m4-5g8c (high): sharp: Vulnerabilities in libheif: GHSA-g89c-p67h-r497 and GHSA-2jg2-4ch7-h545
- GHSA-wq5f-xc86-pv6w (high): sharp : Vulnerability in librsvg dependency CVE-2026-96889

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `sharp`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `sharp`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- sharp 0.34.5 -> 0.35.6 via package.json overrides (transformers 4.0.1 asks ^0.34.5; bumping transformers to 4.3.2 would also move onnxruntime-node to 1.30, see DECISIONS.md). Probe in Electron-as-Node: transformers' Node build loads, RawImage decode + resize through sharp 0.35.6 / libvips 8.18.8 work. Commit ade9c4db. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at ade9c4db (after T61-T70): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 22 allowlisted, secrets 0, smoke PASS. Log: .work/check-w9-a.log.
