# The VidTSX render box

From 1.6.0, VidTSX owns one render queue. The app's own renders go through it,
and so can scripts and Claude Code sessions on the same computer, through a
local API and MCP server called **the door**.

The door is **local only and off by default**: it listens on `127.0.0.1`
(never on your network), and nothing can reach it until you turn it on.

- [Turn the door on](#turn-the-door-on)
- [The calls](#the-calls)
- [Claude Code (MCP)](#claude-code-mcp)
- [Own-command jobs](#own-command-jobs)
- [A box on a VPS, through an SSH tunnel](#a-box-on-a-vps-through-an-ssh-tunnel)
- [The Claude Code render hook](claude-code-hook/README.md)

## Turn the door on

1. Open Settings, Outside access.
2. Tick **Let scripts and Claude Code on this computer send renders**. The
   first time, VidTSX makes a token and stores it encrypted.
3. The port is `47811`. To use another, type it and click **Use this port**.
   If the port is busy, the door stays off and Settings says so.
4. Click **Show** to see the token. Scripts send it on every call as
   `Authorization: Bearer <token>`. **Make a new token** replaces it; old
   copies stop working at once.

Optional: in Settings, under Background, turn on **Keep running in the tray
when I close the window**, so the box keeps working with the window closed.

What the door refuses:

| Request | Answer |
|---|---|
| No token or a wrong token (every call, including health) | 401 |
| A request with a web page's `Origin` header | 403 |
| A body over 2 MB | 413 |
| A bad field (the answer names it) | 400 |
| An unknown job id | 404 |
| More than 100 outside jobs waiting | 429 |

Errors come back as JSON with an `error` message (and `field` for a bad field).
Send `X-Caller-Name: my-script` to have your name shown on the Queue screen.
The token never appears in the app's logs.

## The calls

Every call is under `http://127.0.0.1:47811/v1`. In the examples, `$T` holds
the token.

| Call | What it does |
|---|---|
| `GET /v1/health` | `{ ok: true, version }` |
| `POST /v1/renders` | Submit a render. 202 with `{ job, place }` (`place` 1 = next). |
| `GET /v1/renders/:id` | Status of one job. |
| `GET /v1/renders/:id/wait?seconds=60` | Returns when the job ends, or after at most 60 s with its current state: `{ job, ended }`. Ask again until `ended` is true. |
| `GET /v1/renders/:id/events` | A live server-sent-event stream of the job. |
| `GET /v1/renders?offset=0&limit=50` | One page of the whole queue (every source), and whether it is paused. |
| `POST /v1/renders/:id/cancel` | Cancel a job. Only jobs sent from outside; the app's own jobs answer 403. |
| `GET /v1/renders/:id/file` | Download a finished job's file (Range supported). 409 not done yet, 410 the file is gone. There is no way to download by path. |
| `POST /v1/commands` | Submit an own-command job (see below). |

A job has `id`, `state` (`queued`, `rendering`, `done`, `error`,
`cancelled`), `progress` (0 to 100), `source`, `fileName`, `outputFile`, and
when it is useful `waitReason`, `error`, `fileSize` and `download` (the file
address of a finished job).

### Submit a render

The body takes either `filePath` or `source`:

- `filePath`: a full path to a `.tsx` file on this computer. Its relative
  imports and assets work as they do for a render inside the app.
- `source`: the TSX itself (up to 1 MB). It must be one self-contained file
  that uses only the packages the app ships, and may load only its own files,
  fonts and `data:`/`blob:` media. Source that does not compile is refused
  with the first error and its line and column.

Other fields: `compositionId`, `props` (an object), `codec` (`h264` default,
`h265`, `vp8`, `vp9`, `gif`, `prores`, `webp`), `crf` (0 to 63), `scale`
(0.1 to 16), `muted`, `outputPath`, and `requestId`.

- **Output.** By default the file goes to `Videos\VidTSX\outside` (inside
  your output folder). `outputPath` is relative to that folder, or a full
  path inside it or inside an own-command folder. Its extension must match the
  codec. A path that is already taken is refused (409).
- **Request id.** Send your own `requestId` (letters, digits, `. _ : -`). The
  same id with the same body returns the same job (200, `repeated: true`), so
  retrying after a lost answer never renders twice.

```bash
curl -s http://127.0.0.1:47811/v1/renders \
  -H "Authorization: Bearer $T" -H "Content-Type: application/json" \
  -H "X-Caller-Name: my-script" \
  -d '{"filePath":"D:/videos/intro/Intro.tsx","compositionId":"Intro","requestId":"intro-1"}'
# -> 202 {"job":{"id":"<id>","state":"queued",...},"place":1}

curl -s "http://127.0.0.1:47811/v1/renders/<id>/wait" -H "Authorization: Bearer $T"
curl -s -o intro.mp4 "http://127.0.0.1:47811/v1/renders/<id>/file" -H "Authorization: Bearer $T"
```

In PowerShell, use `curl.exe` (not the `curl` alias) or `Invoke-RestMethod`
with `-Headers @{ Authorization = "Bearer $T" }`.

The person at the app always stays in charge: the queue limits, pause and
"Start now" apply to outside jobs too, and no call can force a job to start.

## Claude Code (MCP)

The same calls are MCP tools, served at `http://127.0.0.1:47811/mcp` with the
same token: `submit`, `submit_command`, `status`, `wait`, `cancel`, `list`,
`download`. `download` gives the file's address, name, type, size and local
path (no file bytes over MCP).

1. Turn the door on (above).
2. In Settings, Outside access, click **Copy the Claude Code setup command**.
   The command goes to the clipboard only; it holds the token. It looks like:

   ```
   claude mcp add --scope user --transport http vidtsx http://127.0.0.1:47811/mcp --header "Authorization: Bearer <token>"
   ```

3. Run it once in a terminal. `--scope user` makes the `vidtsx` server
   available in every Claude Code session.
4. Start a new session and check with `claude mcp list` or `/mcp`.

After a new token or a port change, Settings says the copied command no longer
works. Run `claude mcp remove vidtsx --scope user`, copy the command again and
run it.

To stop Claude Code sessions from rendering on their own and send them to the
box instead, install the [render hook](claude-code-hook/README.md).

## Own-command jobs

For projects with their own Remotion version and packages, the box can run the
project's own render command in its folder, inside the queue and its limits.

1. In Settings, Outside access, turn on **Let them run a project's own render
   command** and add the project folders. The list starts empty; subfolders of
   a listed folder are allowed.
2. Submit with `POST /v1/commands` (or the MCP tool `submit_command`):

   ```json
   { "folder": "D:/videos/channel", "command": "node scripts/render-all.mjs --only ep12", "requestId": "ep12-1" }
   ```

3. The first time a command is new for its folder, the job waits with
   `waitReason: "approval"` and VidTSX asks you (with a notification when the
   window is hidden). An approval covers that exact command line; the same
   script with other arguments asks again. No call can approve. A job nobody
   answers fails after 24 hours. Settings lists approved commands and can
   remove them.

Rules:

- Commands run without a shell: no `&&`, pipes or redirection, and one
  approved command cannot start another. Batch files and script launchers
  (`npx`, `npm`, `.cmd`, `.bat`, `.ps1`) are refused with a message naming
  what to run instead (for example `node node_modules/@remotion/cli/remotion-cli.js render`).
- Commands that fetch packages or load code from outside the folder
  (`--config` elsewhere, `node -r` / `--import`) are refused.
- The command runs at low priority, with the cores limit on its whole process
  tree. Its log is kept (the row's Log button). On failure the job carries the
  last lines of the log in `logTail`.
- With `outputPath` the job reports that file; without it, the newest video
  written under the folder while it ran.
- Follow, cancel and download a command job with the same `/v1/renders/:id`
  calls.

## A box on a VPS, through an SSH tunnel

The door listens on `127.0.0.1` only, and 1.6.0 has no option to listen on a
network (it has no TLS and one token). To use VidTSX on a Windows VPS from
your own computer, put a private tunnel in front of it. An SSH tunnel needs
nothing new on the box beyond an SSH server.

On the VPS:

1. VidTSX needs a logged-in desktop session (it is a desktop app). Sign in
   over Remote Desktop, start VidTSX, turn the door on, and turn on "Keep
   running in the tray when I close the window" (and "Start with Windows" if
   the VPS restarts). Disconnect the Remote Desktop window rather than signing
   out.
2. Turn on Windows' OpenSSH Server (Settings, System, Optional features), and
   allow your SSH key. Do not open port 47811 in the firewall.

On your computer:

```bash
ssh -N -L 47811:127.0.0.1:47811 you@your-vps
```

While that runs, `http://127.0.0.1:47811` on your computer reaches the box's
door. Every call above works as written, with the box's token. Use
`source` rather than `filePath` (your files are not on the VPS), and fetch the
result with `GET /v1/renders/:id/file`; no shared disk is needed. Claude Code
on your computer can use the same `claude mcp add ...` command through the
tunnel.

If port 47811 is taken on your computer, pick another local port
(`-L 48000:127.0.0.1:47811`) and use it in your URLs.

Tailscale (or a Cloudflare Tunnel with access rules) works the same way, as
long as it forwards to `127.0.0.1:47811` on the box and only you can use it.

What protects the box: a request through a tunnel looks local, so the box
cannot tell it from a local one. The token protects every call, and for
own-command jobs the approval at the app does: a remote caller cannot run a
command you have not approved. Keep the token private, and make a new one if
it leaks.
