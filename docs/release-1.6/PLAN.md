# Plan: MOSS-Image (1.5.3) and the render box (1.6.0)

> **Status.** `tasked` on 2026-12-04 (challenged the same day). Planned with
> Hasan. Nothing is built. Tasks: [tasks/index.md](tasks/index.md).
>
> **Base.** Build from `main` (1.5.2, `33dcc9d7` on 2026-12-04). The
> `end-to-end-p0` checkout is stale; do not build there. Two branches, each in
> its own worktree under `.vidtsx-temp/`: `release-1.5.3` for MOSS-Image, then
> `release-1.6` for the box, started from `main` once 1.5.3 is merged.
>
> **Source.** Cards A1 to A5 of `docs/feature-menu/FEATURES.md`, narrowed to
> rendering. The code facts below were read from `origin/main` on 2026-12-04.

## 1. What the two releases add

1. **1.5.3: MOSS-Image SFT** as a local image model. Small, and independent
   of everything else here.
2. **1.6.0: the render box.** VidTSX owns one render queue in the main
   process. The app's own features use it, and outside apps reach it through
   a local API and an MCP server. The app can sit in the tray with no window.

Not in either release: TSX generation, flows, models or the asset library from
outside (cards A6 to A9), the non-render heavy work under the queue (most of
A10), and all of Part B.

## 2. Decisions (Hasan, 2026-12-04)

| # | Decision |
|---|---|
| D1 | MOSS-Image: SFT only, text-to-image only, on the pinned `sd-cli`. Editing and a layout editor come later. |
| D2 | The box covers: queue in main, queue options, the app's own renders, tray, the door, and own-command jobs. |
| D3 | Own-command jobs are in (step 6), off by default. |
| D4 | "Close to tray" is off by default. |
| D5 | MOSS-Image ships alone as 1.5.3 as soon as it is measured. The render box is 1.6.0. |
| D6 | "Start now" is an action the user takes inside the app, on any waiting job, including one an outside caller submitted. The API and MCP have no such call. |
| D7 | The queue can be paused and resumed. Pausing a render that is already running is decided by the spike in step 2. |
| D8 | No "listen on the network" option in 1.6.0. Plan it in a later release. |
| D9 | Own-command jobs: the first time a new command appears for a folder, the app asks the user. After a yes it runs without asking. |
| D10 | Outside callers see the whole queue and can cancel only jobs that were submitted from outside. |

## 3. Today

- The scheduler is React state in the window:
  `src/features/render-queue/contexts/RenderQueueContext.tsx` (421 lines). It
  starts one job at a time through `window.api.renderStart` and saves the list
  with a debounce.
- The engine is in main: `src/main/services/remotion-renderer.ts`
  (`renderComposition`, `cancelRender`, an `activeRenders` map).
- Storage is in main: `src/main/services/render-queue-db.ts`, SQLite tables
  `render_queue` and `render_history`. The table has no column for GPU backend,
  hardware acceleration, encoder or report path, so those are lost on restart.
- `handleRenderStart` in `src/main/ipc/render-handlers.ts` sends progress only
  to the window that asked (`event.sender`).
- Agent renders work around the window-owned queue:
  `src/main/services/agents/render-jobs.ts` (its header explains why).
- These call `renderComposition` without the queue:
  `src/main/services/media/remotion-render.ts`, `flows/flow-render.ts`, and the
  builder probes under `tsx-builder/`. Studio exports go through the queue and
  then into `studio/export-engines/`.
- Each job already has its own CPU setting (`cpuUsage`, default from
  `renderDefaultCpuUsage`), passed to Remotion as `concurrency`.
- `window-all-closed` quits the app (`src/main/index.ts`). There is no tray and
  no local server. `express` 4.21.0 and `@modelcontextprotocol/sdk` 1.31.0 are
  already dependencies.
- `@remotion/renderer` 4.0.435 has no pause call: `renderMedia` takes a cancel
  signal and a `frameRange`, nothing else (checked in its type files).

## 4. Steps

Each step ends with its gate passing in the running app (see
`docs/ui-automation-cdp.md`), `npm run check:types` at or under the baseline,
and `npx vitest run` green.

### Step 0. MOSS-Image SFT (release 1.5.3)

- New family `moss` in `src/local-image-engine/family-presets.ts` and the
  `SdModelFamily` type: 1024×1024, 50 steps, CFG 3, text-to-image only.
- Catalogue entries in `model-registry.ts`. The card shows the licence
  (Apache-2.0, not gated), as every catalogue model does.
  - model `leejet/MOSS-Image-SFT-GGUF`: `Q4_0` 3,327,400,800 bytes (default)
    and `Q8_0` 5,705,571,168 bytes;
  - encoder `unsloth/Qwen3.5-9B-GGUF` `Q4_K_M` (5,680,522,464 bytes in the
    November research; confirm against the Hugging Face API);
  - VAE `Comfy-Org/MOSS-Image` `vae/flux2-vae.safetensors` (0.34 GB); reuse
    the FLUX.2 VAE companion if the catalogue already has the same file;
  - `tokenizer.json` from `OpenMOSS-Team/MOSS-Image-Base/tokenizer` (20 MB).
- One click downloads the model with its three companions, as Flux does.
- Runner: pass `--diffusion-model`, `--llm`, `--vae`, `--tokenizer`. Check
  whether `sd-cli-runner.ts` already sends `--tokenizer`; if not, add a
  tokenizer companion kind.
- Fit check: count the encoder and the model together, as the Flux fix did.
  The family's VRAM and RAM floors in `FAMILY_REQUIREMENTS` are set from the
  measurement below, not guessed.

**Gate.** One 1024×1024 image at the defaults with `--offload-to-cpu`, on the
6 GB laptop and on one Vagon tier. Record time and peak VRAM and RAM for each.
The measured time goes on the model card. If the laptop takes more than
10 minutes, the entry is labelled "needs 12 GB" and is not recommended for
smaller cards.

**Not in this step.** The 8-step community LoRA (the November research says it
needs a custom sampler), editing (needs an engine newer than the pin), JSON
layouts.

**Release.** 1.5.3 = this step alone, by the usual path (section 6).

### Step 1. The scheduler moves into the main process

- New service `src/main/services/render-queue/` (scheduler, job store, events).
  It owns the job list, decides what starts, and calls the engine.
- One job record with one id (a random UUID). Add the missing columns (GPU
  backend, hardware acceleration, encoder, report path) plus `source`,
  `priority`, `kind`, `position` and `restarts`. Migrate existing rows.
- IPC: submit, list, cancel, retry, reorder, clear finished. Progress and
  state changes are broadcast to every window, not only the caller.
- `RenderQueueContext` becomes a viewer: it subscribes and sends commands. No
  scheduling logic stays in the window.
- `agents/render-jobs.ts` subscribes to the service directly; the
  renderer-reports-state path is removed.
- **Restart.** Queued jobs start again on launch. A job that was rendering
  when the app died goes back to queued. A job that has been put back twice
  is marked failed ("the app closed twice during this render"), so one bad
  job cannot crash the app on every launch.
- **Records.** Finished jobs stay in the list until the user clears them. The
  box never deletes an output file.

**Gate.** Full regression: a TSX Creator render, a Studio export on each
export engine, an agent render that files into the library, cancel and retry,
kill the app mid-render and relaunch (the job restarts), kill it twice on the
same job (the job is marked failed).

### Step 2. Queue options

- **Limits (Settings).**
  - Heavy renders at once: default 1.
  - Light jobs at once: 2. A light job is a still or a builder probe; it
    does not wait behind a heavy render. Everything else is heavy, including
    a low-resolution video preview.
  - These limits live in Settings under a new "Render queue" section.
  - Cores to leave free: default 2. This is the ceiling for all renders
    together. Each running render gets the smaller of its own CPU setting and
    its share of the cores that remain.
  - Disk-space floor: default 5 GB free on the output drive. A job that would
    start under the floor stays waiting with the reason shown; jobs writing to
    other drives carry on.
- **Per job.** Priority in three levels (high, normal, low); move up and down
  orders jobs inside a level; cancel; retry.
- **Pause and resume the queue.** Paused means no new job starts; the running
  one finishes.
- **Start now** (D6). The job starts at once, over the limit, and also while
  the queue is paused. It is a button
  on the Queue screen for every waiting job, whatever its source, and on the
  screens that submit renders (Studio, flows, TSX Creator). The API and MCP
  have no such call, so only the person at the app can force a job.
- **Source label** on every job: TSX Creator, Studio, flow, agent, or
  "outside" with the name the caller gave. That name is the caller's own
  claim; 1.6.0 has one token, so the box cannot verify it.
- Low process priority for render child processes.
- The Queue screen shows every job with source, label, progress and result,
  and a waiting job's reason (limit, paused, disk space, needs approval).

**Spike: pausing a running render.** Remotion cannot pause. Two candidates:

1. Suspend the render's browser and ffmpeg processes, and stop the stall guard
   (`render-stall-guard.ts`) and Remotion's frame timeout from firing while
   suspended. Test: pause a real render for ten minutes, resume, and compare
   it with an unpaused render of the same job. It passes only with the same
   frame count and matching frames at 20 sampled positions.
2. If that fails: "stop and continue later" renders the remaining frames as a
   second part (`frameRange`) and joins the parts. Larger; it moves to a later
   release.

If candidate 1 fails, 1.6.0 ships queue pause only and says so in the UI. With
candidate 1 working, "Start now" pauses the running renders while its own job
runs; without it, they share the CPU.

**Gate.** Three queued jobs with the limit at 1 run in priority order; pause
holds the second; Start now runs a fourth beside the first; a still runs
beside a heavy render; with the disk floor set above the free space, a job
waits and shows why.

### Step 3. The app's own renders

Route `media/remotion-render.ts` and `flows/flow-render.ts` through the
service as heavy jobs. Builder stills and probes go through it as light jobs.

**Gate.** A flow that renders and a Studio media job both appear on the Queue
screen and obey the limit.

### Step 4. Tray

- Settings: "Keep running in the tray when I close the window" (off), "Start
  with Windows" (off), and "Start minimized", which applies only to the
  start with Windows.
- The first time the window closes to the tray, a notification says the app is
  still running and where to find it.
- Tray menu: open, queue state, pause or resume the queue, quit.
- Starting the app again while it is in the tray opens the window.
- Quit with jobs running asks first. If Windows shuts down, running jobs
  return to the queue on the next launch (step 1).
- Updates: the app rarely quits in tray mode, so the existing update confirm
  is also reachable from the tray. An update never installs while a job is
  running unless the user says "install now".

**Gate.** In the packaged build: close the window with a render running, the
render finishes and the tray shows it; a second launch opens the window; an
update that is ready waits while a job runs.

### Step 5. The door

- **Server.** HTTP in the main process on `127.0.0.1`, off by default. The
  default port is 47811 and the user can change it. If the port is taken, the
  door stays off and Settings says so. Calls sit under `/v1`. The door and
  own-command settings live in Settings under "Outside access".
- **Token.** Generated on first enable, stored encrypted (`safeStorage`),
  shown in Settings on request, with a regenerate button. Every call needs
  it, including health. The token never appears in logs.
- **Refused.** A wrong or missing token (401). A request that carries a web
  page's `Origin`. A body over 2 MB.
- **Calls.** Submit a render, status, wait, cancel, list, a live progress
  stream, download the result, health.
  - Wait returns after 60 seconds at most with the current state; the caller
    asks again.
  - Submit accepts the caller's own request id. The same id sent twice
    returns the same job, so a retry after a lost reply does not render
    twice.
  - Cancel works only on jobs submitted from outside (D10). List and status
    cover every job.
  - A caller may have at most 100 jobs waiting; more are refused (429).
- **What a render submit takes.** The composition, props, output settings,
  and one of:
  - a TSX file path on the box. Its relative imports and assets resolve as
    they do for an in-app render;
  - the TSX source itself. It must be one self-contained file that uses only
    the packages the app ships, with media given by URL.
- **Where the output goes.** Into `Videos\VidTSX\outside` by default. A
  caller may name another path only inside the allowed folders of step 6.
- **Download** serves only the output file of a job the box ran, looked up by
  job id. It never takes a file path.
- **MCP.** The same calls as tools, served over HTTP on the same port with
  the same token. Settings has a "copy the Claude Code setup command" button.
- Each request is logged: caller name, call, job id, result.

**Gate.** A script outside the app submits three renders, follows progress,
cancels one and downloads a result. The same from a Claude Code session over
MCP. Each of these is refused: a wrong token, an `Origin` header, cancelling
an in-app job, a download by path, the 101st waiting job. A submit repeated
with the same request id returns the first job.

### Step 6. Own-command jobs

- A job that runs a command in a folder, for projects with their own Remotion
  version and packages.
- Off by default, behind its own setting, with a list of allowed folders. The
  list starts empty, so nothing runs until the user adds a folder.
- **Approval (D9).** The first time a command is new for its folder, the job
  waits as "needs approval" and the app asks the user, with a tray
  notification if the window is closed. After a yes, that command runs
  without asking. "The same command" means the same program and script file
  in the same folder; the arguments after it may change. A command that
  carries code inline (for example `node -e` or `powershell -c`) must match
  exactly. Settings lists approved commands and can remove them. A job that
  waits for approval longer than 24 hours fails.
- Commands run without a shell, so one approved command cannot chain a second.
- The box runs the command at low priority with the core limit applied to the
  whole process tree, keeps the log, and reports the output file, its size and
  the time taken. On failure it returns the end of the log.
- A documented Claude Code hook that blocks direct render commands and points
  to the box. The hook is a file the user installs; the app does not edit
  Claude Code settings by itself.

**Gate.** `node scripts/render-all.mjs` in one LWH repo: the first submit
waits for approval; after a yes it runs beside an in-app render and obeys the
limit; a second submit with other arguments runs without asking. A command in
a folder that is not on the list is refused. A new `node -e` command asks
again.

## 5. Running on a VPS

The door listens on the machine itself only. To use a box on a VPS from
elsewhere, put a private tunnel in front of it (Tailscale, an SSH tunnel or a
Cloudflare Tunnel with access rules). Step 5 lets a remote caller send TSX
source and download the result, so no shared disk is needed.

A request that comes through a tunnel looks local to the box, so the box
cannot tell a remote caller from a local one. What protects it is the token,
and for own-command jobs the approval in the app (D9): a remote caller cannot
run a command the user has not approved.

1.6.0 has no "listen on the public internet" option (D8): the API has no TLS
and one token. A later release can plan it; it would need TLS and a token per
caller.

The app is a desktop app, so the VPS needs a logged-in desktop session.

## 6. Order and release

- **1.5.3:** step 0 alone.
- **1.6.0:** steps 1, 2, 3, 4, 5, 6 in order. Each depends on the one before,
  except tray (4), which only needs step 1.

Slip order for 1.6.0 if time runs out: mid-render pause, then step 6, then the
MCP half of step 5.

Each release goes out as 1.5 did: pre-release on GitHub, packaged smoke on a
clean machine, then Latest.

## 7. Things only Hasan can do

- Start and stop the Vagon machine for the MOSS-Image measurement (step 0),
  and pick the tier. It is paid by the hour.
- Say "go" for each push, tag, publish and "make Latest".
- Approve the first own-command in the app during the step 6 gate.
- Install the Claude Code hook on his own PC (step 6).

## 8. Risks

- Step 1 rewires the core feature. Nothing else starts until its gate passes.
- Tray mode changes the quit path that auto-update relies on.
- Suspending processes for pause may corrupt a render or trip a timeout; that
  is why it is a spike with a compare test.
- The door is a new attack surface on every user's PC; it stays off until the
  user turns it on.
- Start now has no cap. A user who forces several heavy renders at once can
  still overload the PC; that is the user's own explicit action.

## 9. Tests

- Unit: scheduler order, limits, light and heavy lanes, core sharing,
  priority, pause, Start now, restart recovery and the two-restart rule, the
  disk floor, token and `Origin` checks, request-id repeat, the waiting-job
  cap, cancel rights, command approval matching, the folder list.
- Live: the gates above, in the dev app and once in the packaged build.

## 10. Open questions

None. The one result that still decides scope is the pause spike in step 2.

## 11. Technical decisions

- Two branches from `main`, `release-1.5.3` then `release-1.6`, each in its
  own worktree. (left to Claude, while writing the tasks)
- Priority has three levels; move up and down orders jobs inside a level.
  (left to Claude, while writing the tasks)
- Start now also works while the queue is paused. (left to Claude, while
  writing the tasks)
- Light jobs are stills and builder probes only. (left to Claude, while
  writing the tasks)
- Settings sections: "Render queue" for limits, "Outside access" for the door
  and own-command jobs. (left to Claude, while writing the tasks)
- The door's default port is 47811 and its calls sit under `/v1`. (left to
  Claude, while writing the tasks)
- Outside jobs write to `Videos\VidTSX\outside` by default. (left to Claude,
  while writing the tasks)
- The pause spike passes only with the same frame count and matching frames
  at 20 sampled positions. (left to Claude, while writing the tasks)
- `CLAUDE.md` has a "Rules every change follows" section for this work. (left
  to Claude, while writing the tasks)
- A job waiting for approval fails after 24 hours. (left to Claude, while
  writing the tasks)
- The door's token stays readable: stored encrypted and shown on request, not
  shown once and kept only as a hash. (left to Claude, while writing the
  tasks)

- Worktree dependencies come from `npm ci` (exact lockfile, repo `.npmrc`).
  (left to Claude, during the build)
- Check tools pinned exact as dev deps: `@playwright/test` 1.65.1 for the
  Electron smoke, `@secretlint/core` + preset 13.1.0 for the secret scan.
  (left to Claude, during the build)
- The secret scan covers tracked files plus every blob reachable from HEAD,
  not other local branches. (left to Claude, during the build)
- The smoke test builds the app fresh and starts it on a temp profile, so it
  never touches a running dev app. (left to Claude, during the build)
- `flow-render.test.ts` waits up to 15 s instead of 1 s (test-only change).
  (left to Claude, during the build)

- The check's dependency scan needs the npm registry: offline it fails, and
  advisories published later fail it until handled. (left to Claude, during
  the build)
- The check runs vitest with 30 s / 60 s timeouts and 2 retries, so load
  flakes pass; a genuinely flaky test can hide behind the retries. (left to
  Claude, during the build)
- The 31 packages with high/critical advisories (T44-T74) are fixed before
  1.5.3 ships (Hasan, 2026-12-05).
- Dependency fixes by override, not bumps: simple-git 4.1.0 (under
  node-llama-cpp), d3-color 3.1.0 + d3-interpolate 3.0.1, dompurify 3.5.1 plus
  a Vite alias for monaco's vendored copy, sharp 0.35.6 (under transformers),
  ws 8.23.1 (under Remotion; drop it once Remotion pins >= 8.23).
  better-sqlite3 pinned 12.11.1 for Electron 42. Remotion 4.0.5xx needs a
  nested `Internals.VideoProvider` in ShotTimebase (guarded by a test).
  (left to Claude, during the build)
- MOSS-Image reuses the FLUX.2 VAE file (same sha256). T04 measured on the T4
  by running the pinned sd-cli with the app's own argv; laptop numbers come
  from T02's clean run. (left to Claude, during the build)
- Image prompts are capped at 10,000 characters at the IPC entry. Test hook
  `VIDTSX_FAKE_HARDWARE` works only in unpacked builds. The allowlist needs
  id + package + reason, and a stale entry fails the scan. (left to Claude,
  during the build)
- The after-pack check's sharp file list is pinned by a test to the installed
  sharp. Offline speech-to-text cuts audio into pieces of at most 30 s at quiet
  spots. A failed LLM load reloads the previous model. A damaged search model
  is not rebuilt until it is downloaded again. (left to Claude, during the
  build)
- vitest must start from a `D:\` path (PowerShell). From Git Bash's `d:`,
  every test fails. (left to Claude, during the build)

## 12. Challenge notes

Challenge of 2026-12-04, on the whole plan.

Decided by Hasan:

- MOSS-Image ships alone as 1.5.3; the box is 1.6.0 (D5). The plan said both
  "can ship first" and "1.6.0".
- A new own-command needs one approval in the app (D9). Before, any command
  in an allowed folder ran.
- Outside callers see every job and cancel only outside jobs (D10). Before,
  the plan did not say.

Fixed without asking, because there was one sensible answer:

- "Accepted only from the same machine" was removed from step 6. A tunnel
  makes every caller look local, so it could not be enforced. Approval covers
  the risk.
- What counts as "the same command" for approval, and no shell, are spelled
  out.
- Outputs of outside jobs go to the box's folder; another path only inside
  the allowed folders. Before, a token holder could name any path.
- Download takes a job id, never a path.
- The token is stored encrypted, is needed on every call, and is kept out of
  logs. Health no longer answers without it.
- The port can be changed, and a taken port leaves the door off with a
  message. Before, "fixed port" had no answer for a clash.
- Submit takes a request id so a retry does not render twice. Wait has a
  60-second limit. A caller is capped at 100 waiting jobs. Bodies over 2 MB
  are refused.
- Inline TSX must be one self-contained file; a file path resolves its own
  imports.
- "Cores to leave free" and the per-job CPU setting are reconciled: the
  global number is the ceiling, each job gets the smaller of its setting and
  its share.
- Light jobs have their own limit (2).
- The disk floor has a default (5 GB) and a behaviour: the job waits and
  shows why.
- A job that is put back twice after the app died is marked failed.
- Finished records stay until cleared; outputs are never deleted.
- Tray: first-close notification, second launch opens the window, "Start
  minimized" applies only to the start with Windows, no update install while
  a job runs.
- The caller's name is noted as unverified.
- The MOSS-Image gate has exact numbers, its memory floors come from the
  measurement, and the card shows the licence.
- A "Things only Hasan can do" section was added.
- The decisions table is back in order (D7 before D8).
