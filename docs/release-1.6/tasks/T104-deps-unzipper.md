# T104: Fix the high advisory in unzipper

Milestone: M3 · Type: fix · Depends on: none · Seriousness: high (dependency scan)

## What is wrong
Found by worker 29 on 2026-12-08: the dependency scan reports a new high advisory, GHSA-2756-j7rr-9464 (Zip Slip: an archive entry can write outside the target folder) in unzipper 0.12.3. unzipper is a direct dependency and also arrives through electron-builder.

## What a fix must achieve
Move to a version of unzipper (direct and transitive) that is not affected, or replace it, so the advisory no longer appears. Never allowlist it: ignoring a security finding is Hasan's call. If no fixed version exists, add a you task for Hasan with the options and leave this task todo with the note "waits on <id>".

## Done when
- [x] The dependency scan no longer lists GHSA-2756-j7rr-9464.
- [x] Every code path that extracts archives with unzipper still works (unit tests, plus one test that an entry with `../` in its path is refused or kept inside the target folder).
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.

## Result (worker 32, 2026-12-08)
- unzipper 0.12.3 -> 0.12.5 (pinned; GHSA-2756-j7rr-9464 is fixed from 0.12.4). electron-builder's app-builder-lib asks for `^0.12.3`, so it dedupes onto 0.12.5: `npm ls unzipper` shows one copy. No allowlist entry.
- `src/main/services/download-manager/download-extract-zip.test.ts`: a normal zip extracts (with a folder), `../escape.txt` is not written outside, `../out-evil/pwned.txt` (the advisory's sibling-prefix case) is not written into the sibling folder, a non-zip fails. The sibling test FAILED on 0.12.3 and passes on 0.12.5. The other unzipper users (packages/zip-reader via the package tests, project-package, web-page-export) pass.
- `npm run check` (2026-12-08): types PASS (web 24 / node 8), unit tests PASS, secret scan PASS, smoke PASS (16 app tests), dependency scan FAIL only on the two T93 tar ids (GHSA-343g-5v7x-x325, GHSA-5qxq-cgm8-6j7r).
