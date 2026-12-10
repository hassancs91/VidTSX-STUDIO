# T48: Fix the critical advisories in tar

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 18 serious advisories in `tar` (a direct dependency), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `tar` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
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
