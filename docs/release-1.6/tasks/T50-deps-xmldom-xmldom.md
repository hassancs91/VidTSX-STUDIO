# T50: Fix the high advisories in @xmldom/xmldom

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 13 serious advisories in `@xmldom/xmldom` (pulled in by other packages), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `@xmldom/xmldom` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-27p8-2357-5qqv (high): xmldom: DocType `name` Injection Bypasses requireWellFormed
- GHSA-2v35-w6hq-6mfw (high): xmldom: Uncontrolled recursion in XML serialization leads to DoS
- GHSA-4w3w-2rp5-g8jm (high): xmldom: Attribute name injection via setAttribute() bypasses requireWellFormed
- GHSA-8344-3jmq-59r6 (high): xmldom: Quadratic-time attribute deduplication
- GHSA-93r5-fhx6-vmg9 (high): xmldom: Quadratic-time parsing via the malformed-input recovery path — `parseElementStartPart` re-scan and `normalize()` adjacent-text merge
- GHSA-965w-775f-mr7g (high): xmldom: Quadratic-memory consumption
- GHSA-c7q8-3ch8-vqpv (high): xmldom: Processing Instruction Target Injection Bypasses requireWellFormed
- GHSA-f6ww-3ggp-fr8h (high): xmldom has XML injection through unvalidated DocumentType serialization
- GHSA-j759-j44w-7fr8 (high): xmldom has XML node injection through unvalidated comment serialization
- GHSA-w2rr-34g9-rvrj (high): xmldom: Element name injection via createElement() bypasses requireWellFormed
- GHSA-wh4c-j3r5-mjhp (high): xmldom: XML injection via unsafe CDATA serialization allows attacker-controlled markup insertion
- GHSA-x4fp-j954-r2f4 (high): xmldom: End-tag Whitespace-Trim Regex ReDoS — quadratic backtracking in the 0.8.x end-tag parser
- GHSA-x6wf-f3px-wcqx (high): xmldom has XML node injection through unvalidated processing instruction serialization

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `@xmldom/xmldom`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `@xmldom/xmldom`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- overrides @xmldom/xmldom 0.8.15 (only under plist in app-builder-lib; plist build/parse round trip works). Commit 3f12fb41.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
