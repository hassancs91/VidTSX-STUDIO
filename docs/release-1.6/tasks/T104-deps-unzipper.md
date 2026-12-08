# T104: Fix the high advisory in unzipper

Milestone: M3 · Type: fix · Depends on: none · Seriousness: high (dependency scan)

## What is wrong
Found by worker 29 on 2026-12-08: the dependency scan reports a new high advisory, GHSA-2756-j7rr-9464 (Zip Slip: an archive entry can write outside the target folder) in unzipper 0.12.3. unzipper is a direct dependency and also arrives through electron-builder.

## What a fix must achieve
Move to a version of unzipper (direct and transitive) that is not affected, or replace it, so the advisory no longer appears. Never allowlist it: ignoring a security finding is Hasan's call. If no fixed version exists, add a you task for Hasan with the options and leave this task todo with the note "waits on <id>".

## Done when
- [ ] The dependency scan no longer lists GHSA-2756-j7rr-9464.
- [ ] Every code path that extracts archives with unzipper still works (unit tests, plus one test that an entry with `../` in its path is refused or kept inside the target folder).
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
