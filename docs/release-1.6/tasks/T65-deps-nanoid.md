# T65: Fix the high advisories in nanoid

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 3 serious advisories in `nanoid` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `nanoid` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-28wg-ghj8-5hjv (high): nanoid: non-secure generators can loop indefinitely with negative size
- GHSA-2v37-7h3g-55p8 (high): nanoid: custom generators can loop indefinitely when size is zero
- GHSA-xwg4-73v4-xw9w (high): nanoid: Integer Overflow or Wraparound

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `nanoid`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `nanoid`, exercise that path in the running app as well.

## Needs from you
None
