# T137: An MCP caller cannot reach the file it rendered

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by worker 55 (review T41, plan read line by line). Plan step 5 says the MCP server offers "the same calls as tools", and its gate asks a Claude Code session over MCP to do what the script does: submit three renders, follow progress, cancel one and download a result. The tools are submit, submit_command, status, wait, cancel and list (`src/main/services/door/mcp/door-mcp-tools.ts`); there is no download, and a finished job's view (`door/job-view.ts`) gives only the output file's base name (`outputFile`), not where it is. A Claude Code session that submitted TSX source, or any caller that only speaks MCP (plan section 5: a remote caller through a tunnel "can send TSX source and download the result"), learns that `shot_….mp4` exists but cannot get it or find it. T34 narrowed the task to "submit, check, wait, cancel and list" without saying so against the plan.

## What a fix must achieve
An MCP caller can reach a finished job's file by the job id alone, with the door's rules kept (job id only, never a path from the caller; only a job the box ran; the token). For example a download tool, or a finished job's view that names the door's download address for it. Either way the reply never lets a caller name a path.

## Done when
- [x] An MCP caller can get a finished render's file (or its door download address) from its job id
- [x] The expected-failure mark on "T137: the MCP tools offer a download, or a finished job says where its file is" (src/main/services/door/mcp/review-t41-mcp-result.test.ts) is removed, and the test passes.

## Done (worker 56)
- New MCP tool `download` (job id only): returns `downloadPath` (`/v1/renders/<id>/file`, the door's download address: same host, port and Authorization header as /mcp, so it works through a tunnel), the file's name, type and size, and `localPath` (its full path on the box, for a caller on the same computer). Unknown or path-like id, unfinished job (409 text) and file gone (410 text) are refused with the HTTP call's plain messages. A finished job's view (HTTP and MCP) also carries `download`.
- The rule lives in `door/finished-file.ts`, shared with GET /v1/renders/:id/file.
- Tests: door-mcp-tools.test.ts "download (T137)" (normal + refusals, the address served with the token, 401 without), review-t41-mcp-result.test.ts (mark removed), e2e/door-mcp.spec.ts (built app: download tool, then the address serves the rendered file's bytes).
