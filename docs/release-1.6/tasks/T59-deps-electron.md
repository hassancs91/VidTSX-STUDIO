# T59: Fix the high advisories in electron

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 8 serious advisories in `electron` (a direct dependency), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `electron` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-9f4c-93c8-jc8g (high): Electron: Sandboxed iframe can bypass the allow-popups restriction via the OpenURL navigation path
- GHSA-9qh4-3jw8-366w (high): Electron: <webview> can enable Node.js integration in Web Workers despite embedder restrictions
- GHSA-gr2m-v5gq-v685 (high): Electron: Windows opened from a sandboxed top-level document do not inherit its sandbox restrictions
- GHSA-h7rp-cf8h-j98x (high): Electron: Context isolation bypass via Function.prototype.bind hijack
- GHSA-hq2x-r82h-9wj4 (high): Electron drops inherited HTML sandbox restrictions for popups opened through OpenURLFromTab
- GHSA-j84w-jfhq-vhvj (high): Electron: File and HTTP protocol handlers allow cross-origin reads without corsEnabled
- GHSA-jr5w-w6x2-84p9 (high): Electron: Mitigation for compromised eMudhra intermediate certificates
- GHSA-v3j7-r9gq-3gjw (high): Electron: Custom protocol with supportFetchAPI but not corsEnabled allows cross-origin reads

## Blocks
Dependency scanning

## Done when
- [ ] `npm run check:deps` no longer reports the ids above for `electron`
- [ ] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [ ] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `electron`, exercise that path in the running app as well.

## Needs from you
None
