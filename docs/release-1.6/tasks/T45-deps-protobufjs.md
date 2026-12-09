# T45: Fix the critical advisories in protobufjs

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 6 serious advisories in `protobufjs` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `protobufjs` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-66ff-xgx4-vchm (high): protobuf.js: Code injection through bytes field defaults in generated toObject code
- GHSA-685m-2w69-288q (high): protobuf.js: Denial of service through unbounded protobuf recursion
- GHSA-75px-5xx7-5xc7 (high): protobuf.js: Code generation gadget after prototype pollution
- GHSA-jvwf-75h9-cwgg (high): protobuf.js: Process-wide denial of service through unsafe option paths
- GHSA-wcpc-wj8m-hjx6 (high): protobufjs: Denial of service through unbounded Any expansion during JSON conversion
- GHSA-xq3m-2v4x-88gg (critical): protobufjs has an arbitrary code execution issue

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `protobufjs`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `protobufjs`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides protobufjs 7.6.6 (all copies: @google/genai, onnxruntime-web). Commit f7778435.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
