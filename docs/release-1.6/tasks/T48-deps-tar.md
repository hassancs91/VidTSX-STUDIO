# T48: Fix the critical advisories in tar

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 18 serious advisories in `tar` (a direct dependency), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `tar` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-9239-v992-p74f (high, published after T00; not allowlisted, so `npm run check` fails until fixed): node-tar: Denial of service via unbounded memory allocation bypassing maxDecompressionRatio
- GHSA-23hp-3jrh-7fpw (critical): node-tar: Decompression/parse DoS via unlimited input
- GHSA-3wwj-8j6r-q339 (high): node-tar: Symlink containment bypass via chained symlinks lets tar.x() create links that resolve outside the extraction directory (regression since 7.5.5)
- GHSA-4pf9-5fpx-xmr6 (high): node-tar: Symlink target escapes the extraction directory through an in-archive symlink chain
- GHSA-7c32-79xj-j3jp (high): node-tar: A small archive exhausts memory or CPU through path-reservation bookkeeping
- GHSA-8x88-c5mf-7j5w (high): node-tar: Negative tar entry size causes infinite loop in archive replace
- GHSA-9hmx-4f52-v64x (high): node-tar: Decompression within the ratio limit is buffered in memory without backpressure, and zero-size entries queue without bound
- GHSA-ffhw-4r4q-5cwv (high): node-tar: Global PAX extended header injects attacker-controlled linkpath into tar.Parser entries, bypassing strict-mode validation
- GHSA-gvrf-jx37-rjv5 (high): node-tar: Symlink linkpath escape check is lexical: '..' after an in-archive symlink creates symlinks outside the extraction directory
- GHSA-hqgx-p3r3-2cfg (high): node-tar: SymbolicLink extraction escapes the extraction directory on non-Windows hosts via a backslash separator differential
- GHSA-jmj2-9c5q-vw73 (high): node-tar: Symlink linkpath containment bypass via entry paths ending in '/.'
- GHSA-mhqm-9wj8-w7r4 (high): node-tar: Symlink containment bypass via nested symlink + '..' (lexical linkpath check)
- GHSA-mpg7-vg3p-wc3m (high): node-tar: Newline injection in PAX extended-header records enables entry-attribute forgery (path overwrite → npm postinstall RCE on Windows)
- GHSA-ph3c-p786-j4rp (high): node-tar: Non-finite PAX size (Infinity) bypasses validation, causing extraction entry loss and an uncaught exception when re-packing
- GHSA-qv2w-fc3h-pm27 (high): node-tar: Archive framing differential from PAX size still being applied to GNU/PAX meta entries via ReadEntry and related size/precedence inconsistencies
- GHSA-r292-9mhp-454m (high): node-tar: Uncontrolled recursion in mapHas/filesFilter allows uncatchable stack-overflow DoS via crafted long-path tar with member selection
- GHSA-rgjp-p5j7-w36x (high): node-tar parses PAX extended headers by newline-splitting instead of length-delimiting, causing record dropping and forged-field injection
- GHSA-wpwg-r92p-fjjh (high): node-tar: Incomplete NUL-byte truncation in ustar, GNU, and PAX names causes name differentials and async crashes
- GHSA-xm6h-2993-3ch9 (high): node-tar PathReservations.getDirs() quadratic memory amplification via unbounded symlink linkpath depth — uncatchable OOM process kill

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `tar`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `tar`, exercise that path in the running app as well.

## Needs from you
None

## Status (worker 3, 2026-12-05): not done, needs a decision
- Every listed advisory is fixed only in tar >= 8.0.0; no 7.x patch exists. tar 8 (8.0.0 late Nov 2026, 8.1.3 published 2026-12-05) is an API rewrite: `extract()` no longer returns a writable stream ("extract needs input or file"), so download-extract.ts's tar.gz/bz2 code and every build-tool consumer (node-gyp, cacache, @electron/rebuild, app-builder-lib, cmake-js; all declare tar ^7) break under an override. On this Windows machine tar 8.1.3's `create({ file, cwd }, [file])` also wrote an empty 1024-byte archive.
- tar 7.5.24 (newest 7) clears 4 allowlisted ids (23hp, 8x88, ph3c, r292) but brings 4 new highs (GHSA-25mm-r35j-6hgm, GHSA-6wwr-g865-f46r, GHSA-72fp-85cc-g945, GHSA-98v3-7xjr-fg83), so the lock stays on 7.5.13.
- Landed anyway (commit after 12ae6320): tar.gz/bz2 extraction uses stream pipeline() (a corrupt .tar.gz hung forever before) + src/main/services/download-manager/download-extract.test.ts (tar, tar.gz, corrupt archive, path climbing out).
- Options for the user: (a) allowlist GHSA-9239-v992-p74f with the other tar ids until node-gyp/electron-builder move to tar 8; (b) port the app's own extractor to tar 8 once it settles and keep build tools on 7 (the scan still flags their copies). Logged in .work/DECISIONS.md.

## Result (worker 6, 2026-12-05): done per Hasan's decision
- Hasan (2026-12-05): tar stays on 7.5.13 for 1.5.3 and every tar id stays allowlisted, GHSA-9239-v992-p74f included; the port to tar 8 is T75. So the done boxes above are replaced by: the 19 tar ids are allowlisted with that reason (commit b35fba16, allowlist + CLAUDE.md tar line) and `npm run check` passes. Verified by worker 6: check:deps 0 serious / 47 allowlisted, `npm run check` all passed. The boxes are left unticked on purpose: the ids are still reported by `npm audit`, only ignored.
