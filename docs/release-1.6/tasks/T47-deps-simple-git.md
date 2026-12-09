# T47: Fix the critical advisories in simple-git

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 4 serious advisories in `simple-git` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `simple-git` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-858h-whjf-mvg5 (high): simple-git: unsafe-operations plugin bypass via git long-option abbreviation (--receive-p/--exe) -> command execution (residual of CVE-2026-28291)
- GHSA-g4wm-2vf7-vfgr (high): simple-git allows command execution through unblocked Git configuration includes
- GHSA-hffm-xvc3-vprc (high): simple-git is vulnerable to Remote Code Execution
- GHSA-x6jw-m9v5-85vh (critical): simple-git unsafe-operation guard does not block trailer command configuration

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `simple-git`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `simple-git`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides simple-git 4.1.0 under node-llama-cpp 3.18.1 (used only to clone llama.cpp source; import and the used methods load on 4.x; DECISIONS [technical]). Commit d53b171c.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
