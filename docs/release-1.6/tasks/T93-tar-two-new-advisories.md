# T93: Decide on two new tar advisories

Milestone: M2 · Type: you · Depends on: none

## Why
`npm run check` now fails its dependency scan on `release-1.6` (and on main 0724c417)
because two high advisories in `tar` were published after 1.5.3:

- GHSA-343g-5v7x-x325: uncapped linkpath drives quadratic getDirs in async path reservation (out-of-memory DoS)
- GHSA-5qxq-cgm8-6j7r: async extract, deep symlink linkpath reaches quadratic getDirs (heap-exhaustion DoS)

Like the 19 tar advisories already allowlisted, they are fixed only in tar 8 (the T75 port).
Worker 21 tried to add them to `scripts/check/audit-allowlist.json` the same way and the
harness refused it: ignoring a security finding is your call, not a worker's.

## What you need to do
1. Choose one:
   a. Allowlist both ids like the other 19 (add them to `scripts/check/audit-allowlist.json`
      and to the "Known scan findings" list in `CLAUDE.md`), keeping tar 7.5.13 until T75; or
   b. Pull T75 (port the archive code to tar 8) into this run.
2. Reply with `a` or `b`.

## What to give back
`a` or `b`. Until then the check's dependency scan step stays red; every other step is checked as usual.

## Result
Hasan 2026-12-09: **a**. Worker 60 added both ids to `scripts/check/audit-allowlist.json` (package tar, reason "accepted by Hasan 2026-12-09 until T75 (port to tar 8)") and to CLAUDE.md's scan list. The scan has no expiry field; the stale-entry rule (T78) and T75's note make the entries go when tar 8 lands.
