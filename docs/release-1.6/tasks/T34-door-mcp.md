# T34: The MCP server and the Claude Code setup command

Milestone: M5 · Type: build · Depends on: T29, T30, T31, T32, T33

## What to build
The same calls are offered as MCP tools on the same port with the same token, so a Claude Code session in any repo can submit a render, check it, wait, cancel and list. Settings has a button that copies the one command that registers the server with Claude Code. Plan step 5.

## Blocks
None

## Done when
- [ ] A Claude Code session registered with the copied command lists the tools: submit, status, wait, cancel, list
- [ ] A render submitted through MCP appears on the Queue screen and finishes
- [ ] The tools follow the same rules as the HTTP calls: token, cancel rights, the waiting cap, the request id
- [ ] There is no tool for Start now and none that runs a command
- [ ] With the door off, the MCP address does not answer
- [ ] The copied command contains the current port; after the token is regenerated, Settings says the command must be copied again

## How to test
- Code tests: each tool against the queue service, the tool list, the refusals.
- App test: register the server in a real Claude Code session and render a sample composition from it.
- Use the `@modelcontextprotocol/sdk` version already in the project.

## Needs from you
None
