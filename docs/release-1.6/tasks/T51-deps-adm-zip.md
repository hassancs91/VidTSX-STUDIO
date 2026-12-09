# T51: Fix the high advisories in adm-zip

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 5 serious advisories in `adm-zip` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via onnxruntime-node@1.31.1. Move `adm-zip` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-7q85-xj36-vmfc (high): adm-zip: Uncontrolled memory allocation via the declared uncompressed size (DoS)
- GHSA-8238-w5pm-2374 (high): adm-zip: Unhandled error event in async DEFLATE decompression crashes Node.js process (DoS)
- GHSA-j5f4-cc29-5x44 (high): adm-zip extraction preserves SUID/SGID bits from untrusted ZIPs -> local privilege escalation
- GHSA-rcw4-f5rp-g42v (high): adm-zip: Decompression-bomb protection (fix for CVE-2026-39244) can be bypassed by declaring uncompressed size as 0
- GHSA-xcpc-8h2w-3j85 (high): adm-zip: Crafted ZIP file triggers 4GB memory allocation

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `adm-zip`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `adm-zip`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides adm-zip 0.6.1 (only onnxruntime-node's install script; getEntry/extractEntryTo round trip works). Commit 2d58aac3.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
