# T34: The MCP server and the Claude Code setup command

Milestone: M5 · Type: build · Depends on: T29, T30, T31, T32, T33

## What to build
The same calls are offered as MCP tools on the same port with the same token, so a Claude Code session in any repo can submit a render, check it, wait, cancel and list. Settings has a button that copies the one command that registers the server with Claude Code. Plan step 5.

## Blocks
None

## Done when
- [x] A Claude Code session registered with the copied command lists the tools: submit, status, wait, cancel, list
- [x] A render submitted through MCP appears on the Queue screen and finishes
- [x] The tools follow the same rules as the HTTP calls: token, cancel rights, the waiting cap, the request id
- [x] There is no tool for Start now and none that runs a command
- [x] With the door off, the MCP address does not answer
- [x] The copied command contains the current port; after the token is regenerated, Settings says the command must be copied again

## Proof (worker 45)
- Box 1: src/main/services/door/mcp/claude-cli-sees-tools.test.ts runs the real Claude Code CLI (throwaway CLAUDE_CONFIG_DIR/HOME/USERPROFILE) with the copied command: `claude mcp list`/`get` say Connected and the server receives initialize + tools/list (no model call). e2e/door-mcp.spec.ts does the same against the built app. A model-driven session is left to T121 (you).
- Box 2: e2e/door-mcp.spec.ts submits TSX source through MCP with the copied URL + header; the Queue screen row reads "Outside: claude-code" and reaches done.
- Box 3: door-mcp-tools.test.ts (wrong/no token, Origin, in-app cancel refused, 101st waiting job, request id repeat + different body); same submit-once.ts and cancel-outside.ts as the HTTP calls.
- Box 4: the tool list is exactly submit, status, wait, cancel, list (unit + e2e).
- Box 5: e2e turns the door off: nothing listens, the MCP client cannot connect.
- Box 6: setup-command.test.ts, door-controller.test.ts (never/current/stale), e2e (clipboard holds 127.0.0.1:<port>/mcp; after Make a new token the button reads "Copy the setup command again" and the old command fails).

## How to test
- Code tests: each tool against the queue service, the tool list, the refusals.
- App test: register the server in a real Claude Code session and render a sample composition from it.
- Use the `@modelcontextprotocol/sdk` version already in the project.

## Needs from you
None
