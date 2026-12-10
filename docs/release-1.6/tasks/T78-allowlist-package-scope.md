# T78: The dependency allowlist ignores the package it was accepted for

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (the check command's trustworthiness)

## What is wrong
Found by review T05. Every entry in `scripts/check/audit-allowlist.json` names its package (`"package": "tar"`), but `splitByAllowlist` in `scripts/check/audit-filter.mjs` matches on the advisory id alone. The same id reported for another package is ignored silently. Also, an allowlist entry that no longer matches any finding only prints a note, so a stale tar id would stay accepted after the tar 8 port (T75) and hide tar 7 coming back.

## What a fix must achieve
An allowlist entry ignores a finding only when both the id and the package match. A stale entry fails the dependency scan (or the check summary), so the allowlist cannot outlive the risk it accepted.

## Done when
- [ ] Matching uses id and package; the existing filter tests still pass
- [ ] A stale allowlist entry makes `npm run check:deps` fail with a message naming it
- [ ] The expected-failure mark on "an allowlisted id reported for a different package still blocks" (`scripts/check/audit-allowlist-review.test.ts`) is removed, and the test passes.
