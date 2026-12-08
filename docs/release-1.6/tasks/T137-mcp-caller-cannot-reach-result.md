# T137: An MCP caller cannot reach the file it rendered

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by worker 55 (review T41, plan read line by line). Plan step 5 says the MCP server offers "the same calls as tools", and its gate asks a Claude Code session over MCP to do what the script does: submit three renders, follow progress, cancel one and download a result. The tools are submit, submit_command, status, wait, cancel and list (`src/main/services/door/mcp/door-mcp-tools.ts`); there is no download, and a finished job's view (`door/job-view.ts`) gives only the output file's base name (`outputFile`), not where it is. A Claude Code session that submitted TSX source, or any caller that only speaks MCP (plan section 5: a remote caller through a tunnel "can send TSX source and download the result"), learns that `shot_….mp4` exists but cannot get it or find it. T34 narrowed the task to "submit, check, wait, cancel and list" without saying so against the plan.

## What a fix must achieve
An MCP caller can reach a finished job's file by the job id alone, with the door's rules kept (job id only, never a path from the caller; only a job the box ran; the token). For example a download tool, or a finished job's view that names the door's download address for it. Either way the reply never lets a caller name a path.

## Done when
- [ ] An MCP caller can get a finished render's file (or its door download address) from its job id
- [ ] The expected-failure mark on "T137: the MCP tools offer a download, or a finished job says where its file is" (src/main/services/door/mcp/review-t41-mcp-result.test.ts) is removed, and the test passes.
