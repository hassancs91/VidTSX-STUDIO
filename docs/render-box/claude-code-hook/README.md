# The VidTSX render hook for Claude Code

A Claude Code session that renders video on its own (`npx remotion render`,
`node scripts/render-all.mjs`, `python bake.py`) takes every core of your PC
and fights with VidTSX's own renders. This hook stops that and tells Claude
to send the render to the VidTSX render box instead, through the box's MCP
tool `submit_command`. The box runs it at low priority, one heavy render at a
time, beside everything else.

VidTSX never edits your Claude Code settings. You install the hook once, by
hand, with the steps below.

## What is in this folder

| File | What it is |
|------|------------|
| `vidtsx-render-hook.mjs` | The hook. Plain Node.js, no packages. |
| `render-commands.json` | The list of render commands it stops. Edit it freely. |

## Before you start

1. In VidTSX, open Settings > Outside access, turn on the door, and click
   "Copy the Claude Code setup command". Run that command once in a terminal,
   so Claude Code has the `vidtsx` MCP server and its `submit_command` tool.
2. In the same place, turn on "Let them run a project's own render command" and
   add the folders of your video projects. The first time a command is sent
   from a folder, VidTSX asks you to approve it. An approval covers that exact
   command only: the same command with other arguments asks again.
3. Node.js must be on your PATH (`node --version` in a terminal).

## Install (once)

1. Copy this whole folder to your Claude Code folder, for example to
   `C:\Users\<you>\.claude\hooks\vidtsx\` (on macOS or Linux:
   `~/.claude/hooks/vidtsx/`). Keep both files together.
2. Open your Claude Code user settings file, `C:\Users\<you>\.claude\settings.json`
   (`~/.claude/settings.json`), and add this inside its top-level `{ }`. If the
   file already has a `"hooks"` section, add the `PreToolUse` entry to it.

   ```json
   "hooks": {
     "PreToolUse": [
       {
         "matcher": "Bash|PowerShell",
         "hooks": [
           { "type": "command", "command": "node \"C:/Users/<you>/.claude/hooks/vidtsx/vidtsx-render-hook.mjs\"" }
         ]
       }
     ]
   }
   ```

   Use forward slashes in the path, and your own user name.
3. Start a new Claude Code session. Type `/hooks` to see the hook listed.

## What it does

- A command that renders directly is stopped before it runs. Claude is told to
  call `submit_command` with the project folder and the same command line.
- A command that only mentions those words is not stopped: `grep "remotion render"`,
  `git commit -m "fix render-all.mjs"`, `cat bake.py`.
- With VidTSX closed or the door turned off, the message says the box is not
  running and how to run the render directly on purpose.
- The hook never reads or sends the door's token. To see whether the box is
  running it only asks `127.0.0.1:47811` for any answer. If you changed the
  door's port, set `VIDTSX_DOOR_PORT` to it in the environment Claude Code
  starts from.

## Change the list

`render-commands.json` has three lists:

- `tool`: a program and the words after it, e.g. `["remotion", "render"]`
  (also caught through `npx`, `pnpm exec`, `pnpm`/`yarn <tool>`, `bunx`,
  `node_modules/.bin`, a pinned `tool@version`, wrappers such as `nice`,
  `timeout`, `xargs`, `stdbuf`, `env`, and inside shell loops and `if`s).
- `script`: a script file name run by `node`, `python`, `tsx`, `bun` or
  `deno`, in any folder, e.g. `"render-all.mjs"`.
- `npmScript`: a `package.json` script run with `npm run`, `pnpm`, `yarn` or
  `bun run`, e.g. `"render"`.

Save the file; the next tool call uses it. A broken file falls back to a small
built-in list (`remotion render`, `render-all.mjs`, `bake.py`, `npm run render`).

## Run a render directly on purpose

- Run it yourself in your own terminal, outside Claude Code; or
- start Claude Code with `VIDTSX_RENDER_HOOK=off` set for that session
  (PowerShell: `$env:VIDTSX_RENDER_HOOK='off'; claude`); or
- remove the `PreToolUse` entry from `settings.json`.

## Remove

Delete the `PreToolUse` entry you added from `settings.json`, then delete the
`hooks\vidtsx` folder.
