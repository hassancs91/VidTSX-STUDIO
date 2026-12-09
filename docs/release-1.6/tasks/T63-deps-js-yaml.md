# T63: Fix the high advisories in js-yaml

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 3 serious advisories in `js-yaml` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `js-yaml` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-2883-xcg3-v3hh (high): js-yaml: maxTotalMergeKeys does not limit CPU use for empty merge sources
- GHSA-52cp-r559-cp3m (high): js-yaml: YAML merge-key chains can force quadratic CPU consumption
- GHSA-5p4m-2wfm-xmqj (high): JS-YAML: Quadratic CPU consumption in !!omap resolution (3.x and 4.x) — CVE-2026-59870 fix not backported

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `js-yaml`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `js-yaml`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 9, 2026-12-05)
- lockfile js-yaml 4.1.1 -> 4.3.2 (electron-updater's YAML parser; a latest.yml-shaped document parses the same). Commit 5164849d. Ids removed from scripts/check/audit-allowlist.json and CLAUDE.md.
- `npm run check` at ade9c4db (after T61-T70): PASS - types 24/8 (baseline), 7197 tests passed, dependency scan 0 serious / 22 allowlisted, secrets 0, smoke PASS. Log: .work/check-w9-a.log.
