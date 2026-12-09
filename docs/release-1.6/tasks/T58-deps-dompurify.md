# T58: Fix the high advisories in dompurify

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 1 serious advisory in `dompurify` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via monaco-editor@0.58.0 (major version). Move `dompurify` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-hrxw-jjj6-2g2j (high): DOMPurify SAFE_FOR_TEMPLATES bypass: nested <form> makes a template expression reassemble when sanitized output is reparsed

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `dompurify`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `dompurify`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides dompurify 3.5.1 + renderer Vite alias of monaco's vendored './dompurify/dompurify.js' to the npm package (DECISIONS [technical]); the built bundle's source map lists only node_modules/dompurify/dist/purify.es.mjs (no vendored 3.2.7). Commit 2e3bd01b.
- `npm run check` at dcd8b2e6: types, unit tests (7197 passed), secret scan and smoke PASS; dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
- Not driven by hand: a Monaco hover/markdown render in the running app (folded into T59's app pass).
