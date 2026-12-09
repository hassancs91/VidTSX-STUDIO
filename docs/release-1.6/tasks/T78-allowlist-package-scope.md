# T78: The dependency allowlist ignores the package it was accepted for

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (the check command's trustworthiness)

## What is wrong
Found by review T05. Every entry in `scripts/check/audit-allowlist.json` names its package (`"package": "tar"`), but `splitByAllowlist` in `scripts/check/audit-filter.mjs` matches on the advisory id alone. The same id reported for another package is ignored silently. Also, an allowlist entry that no longer matches any finding only prints a note, so a stale tar id would stay accepted after the tar 8 port (T75) and hide tar 7 coming back.

## What a fix must achieve
An allowlist entry ignores a finding only when both the id and the package match. A stale entry fails the dependency scan (or the check summary), so the allowlist cannot outlive the risk it accepted.

## Done when
- [x] Matching uses id and package; the existing filter tests still pass
- [x] A stale allowlist entry makes `npm run check:deps` fail with a message naming it
- [x] The expected-failure mark on "an allowlisted id reported for a different package still blocks" (`scripts/check/audit-allowlist-review.test.ts`) is removed, and the test passes.

## Proof (worker 14)
- `splitByAllowlist` matches id + package; `validateAllowlist` (called by check:deps) refuses an entry without id, package or reason; `scanFailures` turns blocking findings and stale entries into failing lines.
- `npx vitest run scripts/check/audit-allowlist-review.test.ts scripts/check/audit-filter.test.ts`: 10 passed (mark removed; new tests: own-package ignored, stale fails, wrong-package entry is stale, missing package refused, real file valid).
- `npm run check:deps`: 0 serious, 19 allowlisted, 0 stale, exit 0. With a fake entry GHSA-fake-stal-e000 added temporarily: "STALE allowlist entry GHSA-fake-stal-e000 (tar) no longer matches a finding; remove it ...", exit 1 (file restored).
