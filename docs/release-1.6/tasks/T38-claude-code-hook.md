# T38: The Claude Code hook that sends renders to the box

Milestone: M6 · Type: build · Depends on: T36

## What to build
A hook file for Claude Code that the user installs once. It stops a Claude session from running a render command directly (`remotion render`, `render-all.mjs`, `bake.py` and similar) and tells it to submit the render to the box instead. The app does not edit Claude Code's settings by itself; the file and its install steps are in the docs. Plan step 6.

## Blocks
None

## Done when
- [x] The hook file and a short install guide are in `docs/render-box/`
- [x] With the hook installed, a direct `npx remotion render` in a Claude session is blocked with a message that names the box's submit tool
- [x] A command that only mentions those words, such as a `grep` for `remotion render`, is not blocked
- [x] With the box not running, the hook's message says so and tells the user how to run the render directly on purpose
- [x] The list of blocked commands is one file the user can edit

## How to test
- Code tests: the hook's matcher against a table of commands that must be blocked and commands that must pass.
- App test: T39, by Hasan, on his own Claude Code.

## Needs from you
None

## Done notes (worker 50)
- Files: `docs/render-box/claude-code-hook/` (vidtsx-render-hook.mjs, render-commands.json, README.md). Tests: `src/main/services/own-command/claude-code-hook.test.ts` (matcher table, list file, both messages, the hook process fed Claude Code's PreToolUse stdin with a stand-in door, the README's settings snippet).
- "Blocked in a Claude session" is proven with the exact stdin/exit-code protocol Claude Code uses (exit 2 + stderr); a live session needs model calls (none allowed) and is T39.
