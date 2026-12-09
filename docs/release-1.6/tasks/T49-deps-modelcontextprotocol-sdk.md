# T49: Fix the high advisories in @modelcontextprotocol/sdk

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `@modelcontextprotocol/sdk` (a direct dependency), already present on main 33dcc9d7. Audit lists via @modelcontextprotocol/sdk@1.32.2. Move `@modelcontextprotocol/sdk` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-22jm-h49p-29qw (high): MCP TypeScript SDK: Experimental tasks were not tied to the session that created them
- GHSA-46jr-4wx8-v453 (high): MCP TypeScript SDK: One HTTP request within the default size limit could exhaust server memory during validation

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `@modelcontextprotocol/sdk`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `@modelcontextprotocol/sdk`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 4, 2026-12-05)
- @modelcontextprotocol/sdk pinned 1.32.2 (claude-agent-sdk peer ^1.29, genai ^1.25.2 both deduped). Commit 0880e8d0.
- `npm run check` at 80c117da (after T45-T57): types, unit tests (7197 passed), secret scan and smoke PASS; the dependency scan reports only GHSA-9239-v992-p74f (tar, T48).
