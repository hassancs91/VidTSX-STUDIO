# Feature menu: VidTSX as the local hub, and a Studio that can make any video

> **What this is.** A list of features to choose from. It is not a release plan:
> no feature here is assigned to a version. Each card stands on its own so one
> can be picked for a release without reading the others.
>
> **Where it came from.** A planning discussion with Hasan on 2026-12-01 to
> 2026-12-04. Nothing here is built.
>
> **How current the facts are.** The "today" lines were read from the code on
> 2026-12-01, on the `end-to-end-p0` checkout and the `release-2.0` worktree.
> Check them against `main` before building a card.

## The two ideas

1. **VidTSX is the local hub.** Every project on the PC, and every Claude Code
   session, reaches the app through one door: a local API plus an MCP server.
   Every feature in the app can be started and managed from outside.
2. **The Studio grows one video at a time.** Take a finished video, list every
   step that made it, check each step against VidTSX, and build what is missing.

## Rules agreed in the discussion

These apply to every card.

- **The queue is the control.** Claude may submit a job at any time. The queue
  starts it only when the settings allow (for example, at most two renders at
  once). Jobs over the limit wait. There is no "ask first" step.
- **Everything heavy is a job.** Start it, get a job id, check status and
  progress, cancel, collect the result.
- **A feature is built once and reached four ways:** the app's screens, the
  in-app assistant, flows, and outside callers. This extends the "shared first"
  rule in `docs/apps/thumbnail-studio/PLAN.md` (D2).
- **Models use one unified interface**, the same way the Image Studio calls
  different image models today. The call looks the same for a local model and a
  cloud model.
- **No general chat endpoint.** Outside callers trigger the app's features (for
  example TSX generation). They do not get a raw chat pipe to a model.
- **The door is local only**, protected by a token. Keys stay inside the app.

## Size key

- **Small:** the service already runs in the background process; mostly wiring.
- **Medium:** some ownership or storage has to move first.
- **Large:** a new subsystem, or a change to who owns the data.

---

# Part A: the hub

## A1. One job queue in the background process

**What.** One scheduler for all heavy work, with settings: how many heavy jobs
at once, how many cores to leave free, pause. Jobs are stored so they survive a
restart, and queued jobs start again on launch.

**Why.** Several renders at once freeze or shut down the PC. Today nothing
stops that except instructions to Claude.

**Today.**
- The render queue is React state in the window
  (`src/features/render-queue/contexts/RenderQueueContext.tsx`). It runs one job
  at a time, with no priority, pause or reorder.
- Closing the window quits the app and kills the queue.
- Restored queued jobs do not restart by themselves.
- Some job fields are lost on restart (GPU backend, hardware acceleration,
  encoder, report path).

**Needs.** Move scheduling into the main process. One job table with one id
per job. Progress events that any listener can subscribe to.

**Job sizes.** Light jobs (stills, low-resolution previews) may run beside a
heavy one, so a quick still does not wait behind a full render. Heavy jobs obey
the limit in settings.

**Queue screen.** Shows every job from every project with its project name,
label, exact command and progress. Cancel, move up, open the result.

**Depends on.** Nothing. Most other Part A cards depend on this one.

**Size.** Medium.

## A2. Tray and background mode

**What.** The app keeps running in the tray when the window closes, with an
option to start with Windows.

**Why.** The hub must be up whenever a project wants to render.

**Today.** No tray icon. `window-all-closed` quits the app
(`src/main/index.ts`).

**Open question.** Hasan develops VidTSX on the same PC. The installed copy
should be the hub, so restarting a dev build does not kill other projects'
jobs. The single-instance lock already makes dev builds use their own profile.

**Size.** Small to medium.

## A3. The outside door: local API and MCP server

**What.** One local endpoint that exposes jobs (submit, status, wait, cancel,
list) and the app's features. An MCP server on top, registered with Claude Code
once at user level so every repo has the tools.

**Today.** Nothing is reachable from outside the app. The only written trace
is ledger entry Q11 in `docs/NEXT_FEATURES_DESIGN.md` (about line 1042), which
already sets three rules: services must not depend on the window, the headless
entry must be the Electron binary, and the API is loopback only with a token.
Q11 also says "local models only"; the discussion on 2026-12-01 reversed that
for cloud providers called with the user's own keys.

**Needs.** A token. Rejection of requests that come from a web page.

**Depends on.** A1, A2.

**Size.** Medium.

## A4. Renders that run a project's own command

**What.** A job that says "run this command in this folder", for example
`node scripts/render-all.mjs --scale=1 E01Short`. The box queues it, runs it at
low priority with a core limit that covers everything the script starts, checks
disk space, keeps the log, reads progress where it can, and reports the output
file.

**Why.** Over thirty folders under `D:\repos` render with Remotion on
different versions (LWH-Content-Assistant is on 4.0.486, VidTSX on 4.0.435),
each with its own packages and bake steps. Running their own commands works for
all of them without converting anything.

**The flow.**
1. Claude submits the folder, the command, a label and a size.
2. The box answers at once with a job id and the place in the queue.
3. The box waits for a free slot, then runs the command itself in that folder.
4. Claude checks status or waits.
5. The box reports done or failed, the output file, its size and the time
   taken. On failure it returns the end of the log.

**Also needs.** A Claude Code hook at user level that blocks direct render
commands (`remotion render`, `render-all.mjs`, `bake.py` and similar) and tells
Claude to submit to the box. Without the hook the box can be bypassed.

**Depends on.** A1, A3.

**Size.** Medium.

## A5. VidTSX-engine renders from outside

**What.** Submit a TSX file plus props and get a video back, rendered by the
app's own engine. For new projects with no Remotion setup.

**Today.** This is what the in-app queue does (`render:start`, handled in
`src/main/ipc/render-handlers.ts`).

**Depends on.** A1, A3.

**Size.** Small once A1 exists.

## A6. TSX generation from outside

**What.** Send a brief, get a built TSX shot back, with the builder's own still
checks. Hasan named this as the feature he cares about most.

**Today.** The TSX builder is already a background job engine
(`src/main/services/tsx-jobs/tsx-job-engine.ts`), up to four builds at once
(`tsxJobsMaxConcurrent`). It is not under any shared limit.

**Depends on.** A3. Better with A1 so builds obey the same limits.

**Size.** Small.

## A7. Flows and agent tools from outside

**What.** Run an installed flow with its parameters, or call one of the shared
agent tools, from outside.

**Today.** The Agents and Flows registry
(`src/main/services/agents/tools/registry.ts`, about 37 tools) is not tied to
the window. It is the easiest tool set to expose.

**Depends on.** A3.

**Size.** Small.

## A8. Models from outside

**What.** One call per kind (image, video, speech, sound, transcription, 3D)
with the model as a parameter, plus a "list models" call that shows what is
installed or has a key. Results are filed in the asset library.

**Today.**
- Cloud calls use provider keys held by the main process.
- Local image and local video each have their own serial queue
  (`src/local-image-engine/`, `src/local-video-engine/`), with no shared GPU
  limit between them.

**Needs.** A GPU lane in the queue for local models. Cloud calls run in their
own lane, limited only by the provider. A cost log per project is a
convenience, not a requirement.

**Depends on.** A1 (for the GPU lane), A3.

**Size.** Small for cloud, medium for local.

## A9. Asset library from outside, and one library for everything

**What.** Search, fetch and add assets from any project. File Image Studio and
Video Studio results into the library. Import the LWH catalogs (logos, sound
effects, music, faces).

**Today.**
- One global library, folders on disk as the truth, with tags and search
  (keywords plus local embeddings) on `release-2.0`.
- Image Studio and Video Studio keep their own folders and do not file into the
  library.
- An importer for sound catalogs already exists
  (`scripts/import-sfx-library.mjs`).

**Depends on.** A3 for the outside part. The filing part stands alone.

**Size.** Small.

## A10. The app's own heavy work under the same queue

**What.** Bring the app's other heavy paths under A1's limits.

**Today.** About twelve paths skip the queue: flow renders, the caption tool's
render, builder stills, Studio media jobs, local image, local video, Python
models, whisper, the analysis worker, the local chat model, local speech, and
assorted ffmpeg calls.

**Why.** Without this the box protects the PC from other projects but not from
VidTSX itself.

**Depends on.** A1.

**Size.** Medium, and it can be done one path at a time.

---

# Part B: the Studio

Ranked by the video-18 audit (2026-12-01): a 10:08 fully AI-made video with 35
narrated scenes, 35 TSX shots, a HeyGen face in a corner window, and about six
review rounds.

## B1. Voice from the script, in a cloned voice

**What.** A script split into scenes; one take per scene; re-roll with a new
seed; a check of the heard words against the script; listen and lock; word
times saved with each take.

**Why.** All 608 seconds of video-18's sound. Every shot is timed to it.

**Today.** ElevenLabs is wired for sound effects, music and transcription, not
speech. Local voices exist as an agent tool (`text_to_speech`) but are not
clones and not in the Studio.

**Spec to copy.** The voice playground in LWH-Content-Assistant
(`youtube/tools/editor/voice_server.py`, `youtube/tools/narrate.py`). The
planned "Speak" tab in `docs/v2-models/PLAN.md` covers the same ground with
local voices.

**Size.** Medium.

## B2. Shots that follow the words, and can be retimed

**What.** A shot reads word times from the voice, so a new take moves its cues
without rebuilding the shot by hand.

**Why.** All 35 shots in video-18 are cued to words. Version 3 moved five shots
by hand.

**Today.** Shots carry baked timings and receive assets only.

**Depends on.** B1 gives it the most value.

**Size.** Large.

## B3. Shot building at this level

**What.** A shared component library a project can add to, and reliable import
of shots that own their media.

**Why.** All 35 shots lean on a shared library and 80 media references.

**Today.** `@vidtsx/kit` is smaller, there is no project-level kit, and import
attaches only literal media calls (gaps G3 and G5 in
`docs/studio/CAPABILITY_GAPS.md`).

**Size.** Medium to large.

## B4. Review screen

**What.** Open any rendered video from any project. Add timed notes, cut marks
and drawings on exact frames. Claude reads them, replies and marks them done.
Versions of the same video sit side by side.

**Why.** Hasan's notes drove every round of video-18. The per-project feedback
editor is copied into two repos today.

**Spec to copy.** `youtube/tools/review/` in LWH-Content-Assistant. Keep its
`.review.json` file beside the video so old tools still work.

**Today.** The Studio has markers, clip notes and a Notes tab. No drawing, no
pinned comments.

**Depends on.** Stands alone. Better with A3 (Claude reads notes over MCP) and
A4 (a finished job opens in Review).

**Size.** Medium.

## B5. Render checks

**What.** A blink scan of exports, and a centring and clearance check.

**Why.** In video-18 the blink scan ran on 35 shots, three chapter bakes and
two finals, and the centring check changed 11 shots.

**Today.** The builder checks its own stills. Nothing scans an export.

**Size.** Small to medium.

## B6. Music ducking and delivery loudness

**What.** Lower the music under the voice automatically, and export at a target
loudness.

**Today.** Gain and fades only. Loudness is only normalized for library sounds.

**Size.** Small.

## B7. Corner window

**What.** A control to crop the face into a box and place it, without writing
the numbers by hand.

**Why.** 14 shots, 156 seconds of video-18. This is gap G1, narrowed.

**Size.** Medium.

## B8. AI clone

**What.** A new section: script and voice in, avatar clip out, filed in the
library. HeyGen first, as a cloud provider with the user's own key.

**Why.** 15 clips and about 69 seconds on screen in video-18.

**Today.** Nothing in code. `docs/v2-models/PLAN.md` puts local avatar models
in 3.0.

**Spec to copy.** `youtube/tools/heygen_avatar.py` in LWH-Content-Assistant:
dry run by default, the cost measured before and after.

**Depends on.** B1 (the clip is driven by the voice file).

**Size.** Small to medium.

## B9. Page capture with text positions

**What.** Capture a real web page with the rectangle of each word, for
screencast-style shots.

**Why.** About four shots in video-18.

**Today.** `capture_webpage` and `capture_scripted` give stills only.

**Size.** Small to medium.

## B10. Small Studio items

- Lay a set of takes on the timeline with a fixed gap.
- Export one chapter or range.
- Build several shots in parallel.

**Size.** Small each.

## B11. Claude Code edits Studio projects

**What.** An outside Claude session creates and edits Studio timelines.

**Needs.**
- Studio tools reachable from outside.
- The main process owning the project, so outside edits and the open editor do
  not overwrite each other.
- Direct edit tools: move, trim, split, delete.
- A saved edit log with restore.

**Today.** The 30 Studio tools work only for the in-app assistant with the
editor open. An open editor overwrites outside edits. Undo is 100 steps in
memory.

**Depends on.** A3.

**Size.** Large.

---

# Part C: the method

## C1. Video audit as a repeatable step

**What.** For each finished video, list every step from raw material to the
delivered file and mark it yes, partly or no for VidTSX. Add the result to
`docs/studio/CAPABILITY_GAPS.md`.

**Change from earlier audits.** Cover the whole job (voice, clone, review,
checks), not only the timeline.

**Done so far.** video-2, video-10, short-02, video-14 in the ledger. Video-18
was audited on 2026-12-01; the full result is in `video-18-audit.md` beside
this file and is not written into the ledger yet.

---

# Note on Claude subscriptions

Checked on 2026-12-01; read the live pages again before relying on this.

- Triggering the app's own features from outside (for example TSX generation)
  is the same use as clicking in the app. It raises no new question.
- A general chat endpoint that routes other tools through a user's Claude
  subscription is the case Anthropic's text points at ("route requests through
  Free, Pro, Max, or Ultra plan credentials on behalf of their users"). It is
  out of scope here, so the question does not arise.
- Sources: `https://code.claude.com/docs/en/legal-and-compliance` and
  `https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan`.

# Not in scope

- A general chat endpoint for outside tools.
- An "ask first" approval step before renders.
- Any hosted service, account or cloud storage.
