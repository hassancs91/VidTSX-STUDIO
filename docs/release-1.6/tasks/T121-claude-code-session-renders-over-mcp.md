# T121: Render from a real Claude Code session over MCP

Milestone: M5 · Type: you · Depends on: T34

## Why
T34 is built and proven without a model call: the real Claude Code CLI,
registered with the copied command on a throwaway config, connects to the
door and asks for its tool list (`claude mcp list` / `get` do initialize +
tools/list), and an MCP client using exactly the copied URL and header lists
the five tools and renders a composition that shows on the Queue screen and
finishes (e2e/door-mcp.spec.ts). What workers may not do is the one step that
needs a model: a Claude Code session choosing and calling the tools. That
costs model usage, and this run has no budget for it.

## Steps (about 5 minutes; uses your Claude Code plan or key)
1. Open the release-1.6 app. Settings > Outside access: turn the door on.
2. Click "Copy the Claude Code setup command". Paste it in a terminal (any
   folder) and run it. Expect "Added HTTP MCP server vidtsx ... to user config".
3. Run `claude mcp list`. Expect `vidtsx: http://127.0.0.1:<port>/mcp (HTTP) - Connected`.
4. In any repo start `claude` and type `/mcp`. Expect "vidtsx" connected with
   5 tools: submit, status, wait, cancel, list (no Start now, nothing that
   runs a command).
5. Ask: "Use the vidtsx tools to render this composition, wait for it and
   tell me the output file:" and paste a small TSX, for example
   ```tsx
   import React from 'react';
   import { AbsoluteFill, useCurrentFrame } from 'remotion';
   export const compositionConfig = { id: 'hello', width: 640, height: 360, fps: 30, durationInFrames: 60 };
   export default () => <AbsoluteFill style={{ background: '#123', color: 'white', fontSize: 80 }}>{useCurrentFrame()}</AbsoluteFill>;
   ```
6. Expect: Claude calls submit (source), then wait; the app's Queue screen
   shows the row as "Outside: claude-code" and it finishes; Claude reports the
   file name (in Videos\VidTSX\outside).
7. In Settings click "Make a new token". Expect the note "Copy the setup
   command again"; in Claude Code `/mcp` now shows vidtsx failing until you
   copy and run the new command (it replaces the old entry; if it says the
   name exists, run `claude mcp remove vidtsx -s user` first).
8. Tell the next worker if any step differed (paste what Claude or the app
   said, never the token).

## Done when
- [ ] Steps 4 and 6 behaved as written
