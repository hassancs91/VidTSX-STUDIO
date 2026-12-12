# Driving the app for UI verification (Chrome DevTools Protocol)

> Flows screens (W8, 2026-09-10): the Flows-specific recipe, markers and lessons are in `docs/flows-ui-automation.md`.

How to launch the dev app and click through it programmatically, so a change can
be verified in the real app instead of only in unit tests. No Playwright or
Puppeteer — Node ≥ 22 has global `fetch` and `WebSocket`, which is all CDP needs.

Everything here was learned by doing it during Studio phases S1–S3
(2026-08-07/08). The two rules under [Visibility](#the-visibility-rule-read-this-first)
and [Delete flows](#safety-delete-flows-differ-per-feature) are the ones that
bite; the rest is convenience.

## Launch

```powershell
Remove-Item env:ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
$env:VIDTSX_QUIET_WINDOWS = '1'   # never interrupt the person using this PC
pnpm exec electron-vite dev -- --remote-debugging-port=9222
```

**Always launch with `VIDTSX_QUIET_WINDOWS=1`** (2026-12-12,
`src/main/utils/quiet-windows.ts`, development builds only). The app's windows
open past the edge of the monitors, never take the focus, have no taskbar button, and
no Windows notification is raised, while the page keeps painting. The app
tests set it themselves (`playwright.config.ts`); set it to `0` to watch a run.
In this mode do not "restore" or raise the window with user32 (`ShowWindow`,
`SetForegroundWindow`, `SetWindowPos`), as older notes below do: that puts it
back in front of the user. Launch without it only when the user asks to see
the app, or the check needs the real desktop (a native dialog, a notification).

`ELECTRON_RUN_AS_NODE` is inherited from the Claude Code process itself and makes
Electron boot as a bare Node runtime with no window. Clearing it first is not
optional. Run the dev server in the background, then poll
`http://127.0.0.1:9222/json/list` until a target of `type: "page"` appears —
the window is not ready the moment the process starts.

Note the app takes a single-instance lock. An installed copy of VidTSX Studio
running in the background will make the dev instance exit immediately; close it
first.

**Keep the launching process alive until a page target answers** (2026-09-07,
two sessions, same invocation, opposite results). One session's launcher
returned about a second after spawning the app, and again about twenty seconds
later on a second try; the app booted properly each time — its log recorded
main-process init complete and the window created at 14:19:05, 14:19:48 and
14:21:12 — and then vanished within roughly fifteen seconds, three times over.
The other session launched through
`.vidtsx-temp/bench/stage3/restart-dev-app.ps1`, whose tail polls
`/json/list` for up to 180 s and therefore stays alive until the window
answers; that app outlived the session on both restarts that afternoon. A
launch left running in the background from the Bash tool worked as well, and
it is long-lived for the same reason. Every attempt on both sides had
`ELECTRON_RUN_AS_NODE` cleared (confirmed empty) and both output streams
redirected to files, so neither of those is the explanation here and the
mechanism is unconfirmed. Treat it as a rule anyway: launch through that
script, or from any launcher that stays alive until a `type: "page"` target
appears — never from a call that returns as soon as the process is spawned.
Passing the launch as a shell command string (`bash -c "sleep 45; bash
run.sh"`) also exited silently; pass a script FILE instead.

Readiness time varies widely — that script's own poll reported 28 s on one
restart and 92 s on the next, same machine, same command — so always poll,
never sleep a fixed amount. Give the app about a minute more before the first
driver run: a run 30 s after a healthy restart found no project cards and
exited.

Two more launch/driving lessons (2026-08-20, Slice 2 A/B run):

- **Add `--disable-features=CalculateNativeWinOcclusion`** (plus
  `--disable-backgrounding-occluded-windows --disable-renderer-backgrounding`)
  to the dev launch when screenshots matter. Windows occlusion tracking marks
  a fully-covered window `visibilityState: "hidden"`, the compositor stops
  producing frames, and `Page.captureScreenshot` hangs forever — while
  `Runtime.evaluate` and `Input.dispatchMouseEvent` keep working, which makes
  it look like a driver bug. `Page.bringToFront` does not reliably fix it
  when another window keeps re-covering the app.
- **Never let a CDP failure strand a pressed mouse button.** If the driver
  dies between `mousePressed` and `mouseReleased` (e.g. a screenshot timeout
  in the same session), the page keeps the button down and every later
  `mouseMoved` becomes a drag — this silently moved a timeline clip by 40
  seconds before it was caught. Wrap press/release in try/catch and send a
  best-effort `mouseReleased` on any error. Also measure coordinates and
  click in the SAME driver session — panel scroll positions shift between
  connects, and a stale rect clicks the wrong thing. A control found by text
  can also sit BELOW its panel's fold (`offsetParent` non-null, but
  `elementFromPoint` returns whatever paints there) — `scrollIntoView` it,
  then re-measure, then click.

## Minimal driver

```js
// drive.mjs — node drive.mjs   (Node >= 22)
const PORT = 9222;

async function findPage(match = 'VidTSX') {
  for (let i = 0; i < 60; i++) {
    try {
      const targets = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      const page = targets.find((t) => t.type === 'page' && (t.title ?? '').includes(match));
      if (page) return page;
    } catch { /* server not up yet */ }
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error('No page target — is the dev app running with --remote-debugging-port?');
}

function connect(url) {
  const ws = new WebSocket(url);
  const pending = new Map();
  let nextId = 1;
  const ready = new Promise((r) => ws.addEventListener('open', r));
  ws.addEventListener('message', (e) => {
    const msg = JSON.parse(e.data);
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.reject(new Error(msg.error.message)) : p.resolve(msg.result);
  });
  return {
    ready,
    send(method, params = {}) {
      const id = nextId++;
      return new Promise((resolve, reject) => {
        pending.set(id, { resolve, reject });
        ws.send(JSON.stringify({ id, method, params }));
      });
    },
    close: () => ws.close(),
  };
}

const cdp = connect((await findPage()).webSocketDebuggerUrl);
await cdp.ready;

async function evaluate(expression) {
  const { result, exceptionDetails } = await cdp.send('Runtime.evaluate', {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });
  if (exceptionDetails) {
    throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
  }
  return result.value;
}

// Screenshot for visual checks:
// await cdp.send('Page.enable');
// const { data } = await cdp.send('Page.captureScreenshot', { format: 'png' });
// await (await import('fs/promises')).writeFile('shot.png', Buffer.from(data, 'base64'));
```

## The visibility rule (read this first)

**Every DOM query must be filtered to visible elements.**

```js
const visible = (sel, root = document) =>
  [...root.querySelectorAll(sel)].filter((el) => el.offsetParent !== null);
```

`src/renderer/App.tsx` keeps every *visited* screen mounted and hides the
inactive ones with `display: none` (see the `visitedScreens` map — the wrapper is
`display: isActive ? 'contents' : 'none'`). So `document.querySelector` happily
matches controls on screens the user cannot see. In practice
`button[title="Delete project"]` matched ~169 hidden Creator library rows before
the visible Studio card, and one text-scoped click landed on a hidden
delete-confirm modal in another feature entirely. Nothing was lost that time,
but only because the click did not complete.

Elements under a `display: none` ancestor report `offsetParent === null`, and the
active screen's `display: contents` wrapper generates no box of its own, so the
filter above is both correct and sufficient.

One exception (hit in the Slice C run): `position: fixed` elements ALSO report
`offsetParent === null`, so the filter hides them even when perfectly visible —
the timeline's `FloatingMenu` (context menus) is fixed. Query those raw
(`document.querySelector('[role="menu"]')`).

## Matching elements by text

Two failure modes, both hit for real:

**Pick the deepest match, not the first.** `textContent` includes descendants, so
a naive `.find()` over all elements returns the app's root container — its text
contains everything. Sort candidates by `textContent.length` ascending and take
the first:

```js
const byText = (text, sel = 'button') =>
  visible(sel)
    .filter((el) => el.textContent.trim() === text)
    .sort((a, b) => a.textContent.length - b.textContent.length)[0];
```

**Scope to the section you mean.** Sidebar nav items share labels with in-screen
buttons — there is a "Transcribe" in the sidebar *and* in the Studio inspector.
Find the panel first, then query inside it, with an exact trimmed-text match.

**An empty result is not evidence the app lost state — screenshot before you
conclude anything.** (2026-09-07, the Videos generation panel.) A helper that
collected job cards by testing `textContent` against `/^(Queued|Generating|
Complete|Failed|Cancelled)/` returned `[]` twice while a Cancelled card was
plainly on screen, as a screenshot taken minutes later showed. That empty list
was read as "the renderer reloaded and dropped its in-memory state", and a
mechanism was invented to explain it — Vite's watcher picking up driver
artifacts — which a direct probe then disproved (plant a marker on `window`,
write files, re-read the marker: it survives; `.vidtsx-temp/` is outside the
module graph). Both the conclusion and its explanation were wrong, and the only
real fault was the selector. A text-prefix match is brittle in exactly the way
the two failure modes above describe, so when a query comes back empty and the
inference would be "the app broke", capture a screenshot first: the app is the
cheaper thing to check, and it is the harness that is usually at fault. This is
the second such case in one day — the other was the launcher, above.

## Getting past native dialogs

OS file pickers cannot be driven through CDP. For folder-as-truth features, seed
the state on disk instead and open it in the UI: write a `project.json` (with
hand-built asset entries carrying real ffprobe values) straight into the Studio
projects root — `~/Videos/VidTSX Studio/projects/<slug>/`. That exercised the
whole timeline, preview, proxy and export path in S2 without ever opening the
import dialog.

Three dialogs have dedicated stand-ins. `VIDTSX_PACKAGE_SAVE=<absolute path>`
replaces the `.vidtsx` export save dialog and `VIDTSX_PACKAGE_PICK=<absolute
path>` replaces the import open dialog, so the whole export → import round trip
(strategy tiles with real sizes, the asset table, the import report cards) can be
clicked through for real. An explicit path in the IPC request still wins over
either env var.

The third: the media-relink "Locate…" picker. Launch
the dev app with `VIDTSX_RELINK_PICK=<absolute path>` and the relink handler
uses that path instead of opening the dialog, so the whole renderer flow
(mismatch confirm card, document merge, cache survival) runs for real. Unset
in normal use — an explicit `filePath` in the request still wins over the env
var (that's the mismatch-confirm retry).

A fourth stand-in covers the AI runtime's preflight guards, whose inputs are
machine facts (2026-09-05, Stage 5): `VIDTSX_AI_RUNTIME_OVERRIDES` is one JSON
object — `{"root":"C:/very/long/path","freeBytes":1000000000,"driverVersion":
"470.00","vramTotalMB":2048,"gpuName":null}` — read once per process and ignored
in packaged builds. `root` replaces the runtime folder (a 190-char path trips
the MAX_PATH guard; a short empty one makes the runtime "missing" so the
install buttons render), `freeBytes` the disk probe, the GPU fields nvidia-smi.
Each guard is a separate launch. Two things learned driving them: the Image
Studio "Remove background…" input is the `accept="image/*"` input whose
previous sibling is that button (the gallery has several file inputs), and a
status read taken while Remove is deleting the folder used to scan as
"broken" — fixed, but poll for `missing`, not for "not installed".

More pickers with stand-ins (2026-10-01/02, go-live 3a), each read only when
the request carries no path of its own:

- `VIDTSX_MEDIA_PICK=<path;path>` — the Studio media pool's Import.
- `VIDTSX_SHOT_PICK=<path>` — the Shots panel's "Import .tsx file…".
- `VIDTSX_TEMPLATE_PICK=<path>` — the Templates gallery's "Import…" (a `.vidtsxtemplate`).
- `VIDTSX_DIALOG_PICK=<path;path>` — the shared `dialogOpen` picker (template
  image and audio fields, among others): it answers with the first path the
  requested filters accept, so one list can serve an image field and an audio
  field in the same run.
- `VIDTSX_SAVE_PICK=<path>` — Save dialogs opened through `showSaveDialogForSender`
  (`src/main/utils/save-dialog.ts`; today 3D, Images and Videos › Save As, and the
  screenshot Save): that path, as if chosen.
- `VIDTSX_FAKE_HARDWARE=<vramGB>,<ramGB>` — dev (unpackaged) app only: the model
  fit checks grade a machine of that size (`src/main/services/hardware-test-override.ts`),
  e.g. `4,8` to open AI Models as a machine under MOSS-Image's floors. `null` for an unknown GPU.

A double-click on a package is driven by a SECOND `electron.exe .` on the same
`--user-data-dir` with the package path on argv: it hits the single-instance
lock, forwards argv to the running instance and exits. `window.confirm`
prompts (a template downgrade, Remove) are answered by overriding
`window.confirm` in the page before the click.

## Synthetic drags and performance measurement

React 19 picks up synthetic pointer events through the root container:
`pointerdown` on the target element, then `pointermove` / `pointerup` dispatched
on `window`, each with `{ bubbles: true, clientX, clientY, pointerId: 1 }`.

For perf work, dispatch one `pointermove` per `requestAnimationFrame` and record
the rAF deltas — that measures what the user actually feels, rather than how fast
a loop can fire events. Numbers swing ±10 ms run to run on a dev machine with the
bundler running, so take several samples and report a range, not a single figure.
This is how the S2 100-cut scrub checkpoint in `STATUS.md` was measured.

## Playback needs a visible window; scroll containers nest

Two more, learned during the Slice A click-through (2026-08-12):

**Playback is frozen while the window is occluded.** Chromium throttles rAF in
a covered/backgrounded window, so the Remotion Player's clock, the playhead,
and anything frame-driven simply stop — while React state updates (clicks,
paste, undo) keep working, which makes the freeze easy to misread as a feature
bug. Send `Page.bringToFront` before any test that plays.

**…and a MINIMIZED window is worse (2026-08-13 sweep).** Minimized means
`document.visibilityState === 'hidden'` and rAF stops entirely —
`Page.bringToFront` raises but does NOT restore a minimized window, so every
rAF-fed readout (toolbar clock, playhead) freezes while pointer/keyboard
tests keep passing. Restore it at the OS level first (user32
`ShowWindow(hwnd, SW_RESTORE)` + `SetForegroundWindow` via PowerShell), then
`Page.bringToFront`. Sanity-check with a
`requestAnimationFrame`-vs-timeout race before trusting any clock assertion.

**Remotion pools shared `<audio>` tags.** The Player pre-creates a handful of
`<audio>` elements and reassigns them; counting audio tags or reading their
`volume` proves nothing. Assert audibility with `paused === false` during
playback (e.g. mute-track semantics: audible-tag count 1 → 0 → 1 across
mute/unmute).

**Pick the INNERMOST scroll container.** The timeline lanes' scroll div is not
the first visible `.overflow-auto` that contains clips — an outer wrapper (84
px wider, never horizontally scrollable) matches earlier in document order and
reads `scrollLeft: 0` forever, silently invalidating every scroll assertion
and write. Filter to candidates that contain no other candidate:

```js
const cands = visible('.overflow-auto').filter((el) => el.querySelector('.cursor-grab'));
const scrollEl = cands.find((el) => !cands.some((o) => o !== el && el.contains(o)));
```

## Safety: delete flows differ per feature

Studio project delete goes through `shell.trashItem` with an `fs.rm` fallback
(`src/main/services/studio/project-store.ts`) — recoverable from the Recycle Bin.
Other features call `fs.rm` directly, which is permanent. Never drive a delete
through a text-matched button without visibility scoping, and prefer seeding
throwaway state on disk over deleting anything real.

## Long runs: standby, the render queue, and the dev page (2026-09-03, T5/T6)

Three things that cost a measurement each during the long-project wave:

- **The laptop enters Modern Standby when nobody touches it, and that
  suspends everything** — ffmpeg proxy children, Remotion renders, your own
  samplers. Synthetic CDP input does not count as activity. Before a run
  longer than a few minutes, hold the machine awake from a background
  PowerShell: `Add-Type` a `kernel32!SetThreadExecutionState` binding and call
  it with `ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED`
  (`0x80000003`), then keep that process alive; the state is released when
  it exits. Check every timing afterwards for holes (`scripts/bench/
  sample-machine.mjs` output makes them obvious).
- **Never call `window.api.renderQueueLoad()` while a render is active.** It is
  the startup-recovery path: it rewrites every `rendering` row in the queue
  DB to `error: "Render was interrupted when the app closed"`. The render
  itself carries on in the main process. Read active renders from
  `window.api.renderQueueGet()`; read the outcome from `renderHistoryLoad()`
  after the job leaves the active list. `scripts/bench/studio-export.mjs`
  does it this way.
- **The dev page reloads itself after a pause** (the Vite client reconnecting
  to the dev server), which closes your CDP socket mid-await and drops the
  renderer's in-memory queue state — the main process is unaffected.
  Reconnect and retry rather than dying (see the `evaluate` wrapper in
  `studio-export.mjs`); for a multi-hour render, prefer a built app.

## Clicking: three ways to hit the wrong thing (2026-09-07, video Stage 5)

**A loose fallback match is fine where the worst case is harmless, and never
where it can reach a destructive control.** A cleanup loop meant to clear
reference-media chips was written as "the single button inside any visible div
whose first titled span looks like a path". Job cards matched it too, and the
loop pressed **Cancel** on two live cloud video jobs — several minutes and about
a dollar each, unrecoverable. The bench driver has the same shape in its project
matching (exact, then parenthesised, then a loose `includes`) and it picked the
wrong project once; that was survivable only because the worst an export does is
write a new file. So grade the fallback by what it can reach: for Cancel,
Delete, Run, or anything that spends money, **match exactly or refuse to act**.
Either way, scope the query to the group you mean (`groupDiv('Reference
Videos')`, then its own children), assert the element reads what you expect
before clicking, and never loop a click over a set you have not printed first.

**Prefer `element.click()` — a rect you never compute cannot go stale.** For
buttons, cards, chips and tabs, matching the element and calling `.click()` on
it removes the whole coordinate failure mode below: nothing to scroll into view,
nothing to mis-measure, and no way for a click to land on a neighbour. Reserve
`Input.dispatchMouseEvent` for the cases where a real pointer sequence is the
thing being tested — a drag, or React Flow's canvas, which selects a node only
from a genuine event and ignores a synthetic `.click()`.

When you do need coordinates, two traps:

**Filter by visibility before you take an element's rect.** The visibility rule
above is not only about clicking hidden screens: an unfiltered
`document.querySelectorAll('.react-flow__node')` returns nodes from *every* flow
editor visited this session, because those screens stay mounted. The first match
was a node in a hidden editor, its `getBoundingClientRect()` was stale, and
every click computed from it landed on empty canvas. `visible(sel)` first, then
`rectOf`.

**Scroll before you measure.** A rect with a negative `y` means the element is
above the scroll port; the click is dispatched into nothing and the run carries
on as if it had worked. `el.scrollIntoView({ block: 'center' })` and *then* take
the rect — the panel scrolls as fields are added, so a rect that was valid two
steps ago may not be now.

Two related notes:

- `Input.dispatchMouseEvent` coordinates are CSS pixels and land exactly, device
  pixel ratio notwithstanding — calibrate before blaming it (arm a capturing
  `mousedown` listener, dispatch at a known point, read back `clientX/clientY`).
  When a coordinate click "does nothing", the causes are the two above, not the
  mapping.
- **A backslash Windows path loses one level of escaping through
  `Runtime.evaluate`** — `\v` in `...\video-studio\videos\...` came back as a
  vertical tab, and the path arrived relative, so the main process resolved it
  against the repo and reported ENOENT. Pass forward slashes; Windows fs calls
  take them.

**`Page.captureScreenshot` hangs when the window is occluded.** It answers
promptly for a while and then simply never returns, which reads exactly like a
dead renderer — meanwhile `Runtime.evaluate` still answers in milliseconds. Ping
with an evaluate before concluding anything, and pass `fromSurface: false`,
which captures without the compositor and does not hang.
## Agents: a smoke recipe, and two escaping traps (2026-09-08, agents Stage 6)

The Agents feature is drivable end to end without touching a file dialog. The
working harness is `.vidtsx-temp/stage6/` (gitignored): `lib.mjs` is the CDP
driver, `drive.mjs` the card helpers, `enter.mjs` re-enters the workspace after
an HMR reload, `run.mjs` a whole Motion Post run.

**The smoke test, in order.** Each line is one thing that has broken at least
once, and the order matters — a step that fails leaves the next one meaningless.

1. **Install without a dialog.** `AGENTS_INSPECT` and `AGENTS_INSTALL` both
   take a `filePath`, so a driver can go straight through the IPC:
   `window.api.agentsInspect({ filePath })` then `agentsInstall({ filePath })`.
   Use forward slashes. `VIDTSX_AGENT_PICK` stands in for the OS picker when
   you want the *dialog* path instead.
2. **Leave the workspace before looking for a card.** The gallery is not
   mounted while an agent workspace is open, so `AgentCard` is simply not in
   the DOM — click `button[title="All agents"]` first. This is the same shape
   as the file-association bug Stage 5 found.
3. **Drive the starter through the ordinary cards.** A select node renders as
   `[data-interaction-card="pick"]`, a text node as `"form"`. Match candidates
   on `[data-interaction-option]` and read `aria-pressed`; the card's primary
   button starts with "Send".
4. **The opening arrives PREFILLED and is never auto-sent.** Read the composer
   textarea's `value`, then click `button[title="Send (Enter)"]` yourself.
5. **A live render shows on the stage.** Select the `job` artifact from the
   filmstrip (`button[title]` ending in `(job-N)`), and the viewer reads
   "Render queue · Running" with a **Cancel** button. Both only appear when
   `matchRenderRow` finds the row, so this is the check that the queue's
   mid-flight id rewrite is still handled.
6. **Cancel settles as Cancelled** within a few seconds, with no `video`
   artifact and no error text. Confirm on disk:
   `%APPDATA%/VidTSX Studio/agent-sessions/<agent>/<session>/artifacts.json`.
7. **`ask_user` clears.** With a card up, `session.json` holds
   `pendingInteraction`; "Skip and chat" empties it within two seconds and the
   next message goes through normally.
8. **Usage is attributed.** `window.api.aiUsageGetAgents({})` returns one row
   per agent, and AI → Providers → Usage shows the same table above the log.

**Pin every reading to ONE artifact.** Reading "whichever Render-queue box is
on the stage" is fine with one job and meaningless with two — and an agent
asked to render twice produces two job artifacts on ONE output path. Half a
session was spent chasing a state I had made ambiguous myself. Select the
artifact by id first, then read.

**A regex literal inside a `q()` template literal silently loses its
backslashes.** `/\(job-\d+\)$/` written in the driver arrives at the page as
`/(job-d+)$/` and matches nothing at all — no error, just an empty result that
reads exactly like "the feature is broken". The same applies to escaped-bracket
Tailwind selectors: `'div.rounded-[8px]'` reaches `querySelector` unescaped and
throws `not a valid selector`. Match with string methods instead —
`t.indexOf('(job-') > 0`, `t.endsWith(')')` — or find the element by its own
words. Nothing in a driver needs a regex.

**List sessions with `agentSessionsList`, never `agentSessionLoad` (2026-10-21, TSX Builder P5-6).**
`window.api.agentSessionsList({ agentId })` reads the list with no side effects.
`agentSessionLoad` is the app's OPEN path (`AgentService.openSession`): it rewrites
the session's `lastOpenedAt` (which reorders Home's Continue cards and the
workspace's "most recent"), registers the run and starts the video watch. A
driver that "just checks" a session with it has changed what the next screen
shows. Read `session.json` on disk, or list, to look; load only to open.

**A deep link opens its session once (P5-6).** Home → Continue (and a driver's
`vidtsx:agents-open` event with a `sessionId`) carries a token; the workspace
applies it the first time the session list has loaded and never again, so "+"
(which creates a session and refreshes the list) lands in the new session's
starter. Before 10-21 it snapped back to the linked session. To open the same
session again, dispatch the event again (a new token). Check the highlighted
row before Send either way.

**The action bar's Render navigates to the Queue screen**, which unmounts the
workspace and with it the render bridge. A live row on the stage can therefore
only be observed on a render the AGENT started, never on one started from the
action bar.

## Studio exports from the queue: three small traps (2026-09-09, export-engines Stage 4)

- **The sidebar's Queue button reads "2Queue".** Its badge count renders
  BEFORE the label, so an exact-text match on `Queue` finds nothing and the
  driver stays on the Studio screen — where no queue row, and no Cancel
  button, exists. Match `/^\d*Queue$/` on the trimmed text. (`scripts/bench/
  export-cancel-run.mjs` cancels a Studio export from its real queue row this
  way, and prints the matched rows before it clicks, since a queued row and a
  rendering row both carry a Cancel.)
- **A regex in a template literal loses its backslash.** `/^\d*Queue$/` typed
  inside a plain template string reaches `Runtime.evaluate` as `/^d*Queue$/`,
  which cannot match — and the failure reads as "no such button". Write `\\d`
  in the source, or build the body with `String.raw`.
- **A passthrough export is not in `renderQueueGet`'s active list** (only
  Remotion renders are; its browser spans appear there under `<jobId>:spanN`),
  and the Studio screen hides the render chip once frames flow, so neither the
  active list nor the DOM shows its progress line. Subscribe to
  `window.api.onRenderProgress` from the driver and read the event's
  `message` — that is what the queue row shows.

## Studio editor drivers: launch, the test project, and six traps (2026-09-13, video-10 feedback round)

**Launch.** Put the launch in a script FILE and run that file in the
background (the rule in "Launch" above). The one used all day:

```bash
#!/bin/bash
cd /d/repos/VidTSX-STUDIO || exit 1
unset ELECTRON_RUN_AS_NODE
exec pnpm exec electron-vite dev -- --remote-debugging-port=9222 \
  --disable-features=CalculateNativeWinOcclusion \
  --disable-backgrounding-occluded-windows --disable-renderer-backgrounding \
  > "$SCRATCHPAD/dev-app.log" 2>&1
```

Poll `/json/list`, then wait about 40 s more before the first driver run. A
dev app may still be running from an earlier session: check port 9222 first.
Renderer changes hot-reload (and may drop the page back to Home, so a driver
must reopen the project rather than assume the editor is up); main-process
changes (a new IPC channel, a handler) need a restart. Before killing a dev
app, check no `ffmpeg` is running under it — an export dies with it.

**The test project.** Drive `video-10-test` (card text "video-10 test", 20
assets, 12 shots, 59 on-screen clips), never `video-10`. Copy its
`project.json` to your scratchpad before any run and compare afterwards:
everything a run changes must be undone by the run, so only `updatedAt` may
differ. Compare parsed JSON with `updatedAt` blanked, and list the differing
top-level and `settings` keys when it is not identical — key order survives
`{ ...prev.settings, width }` edits, so a reverted setting compares equal.
Undo library side effects too: a "Save to library" brand is deleted through
`window.api.libraryBrandDelete`, and the empty `assets/brands/` it leaves
behind by hand.

**Traps:**

- **The first mouse click after `Page.bringToFront` can only focus the
  window.** Click, check the effect (a selection ring, a count), and click
  again if it did not take.
- **The V1 lane sits at the bottom of the timeline pane and is partly
  clipped.** Hit-test with `document.elementFromPoint` near a clip's TOP edge
  (top + 6 px), not its centre, before clicking it.
- **Tailwind bracket classes are not valid CSS selectors.**
  `querySelectorAll('.rounded-[6px]')` throws. Select by `data-*` attributes
  (`data-media-tile`, `data-shot-card`, `data-pane-tab`, `data-project-settings`…)
  or by title prefix (`button[title^="Remove from project — asks first"]`).
- **A hidden window never produces a frame.** Even with the occlusion flags,
  a window covered by the user's other work reports `visibilityState:
  "hidden"` and `Page.captureScreenshot` waits forever while `Runtime.evaluate`
  and mouse input keep working. Race every screenshot against a 6 s timeout
  and log it as skipped instead of letting it hang the run.
- **A scripted `el.blur()` does nothing when the window has no focus**, so
  an input that commits on blur never commits. Drive the other commit path
  (dispatch a bubbling `keydown` Enter on the input) and assert on the result.
- **`node driver.mjs | tail -30` shows nothing until the driver exits**, and
  a hung driver shows nothing at all. Redirect to a log file
  (`node driver.mjs > run.log 2>&1`) and read it.

Keyboard: `Input.dispatchKeyEvent` with `modifiers: 2` is Ctrl (`key: 'z'`,
`code: 'KeyZ'`, `windowsVirtualKeyCode: 90` for undo); blur the active element
first so the timeline shortcuts receive it. React `<select>` values are set
with the native `HTMLSelectElement` value setter plus a bubbling `change`
event; inputs and textareas with their own setter plus `input`.

## Profiling a project open: marks, long tasks, traces (2026-09-13, video-10 feedback item 2)

**What to read.** Every stage of a Studio open drops a User Timing mark named
`studio-open:<stage>` (`src/features/studio/services/open-timing.ts`; cleared
when the next open starts): `load:start/end`, `media-prepare:start/end`,
`reconcile:start/end`, `shot:ipc-start|ipc-end|import-end:<shotId>`,
`waveform:read:<assetId>`, `interactive` (the loading overlay retired). A
driver reads them with `performance.getEntriesByType('mark')`. Before the
click, install a `PerformanceObserver({ type: 'longtask' })`, an rAF loop that
records gaps over 50 ms, and a capture-phase `pointerdown` listener that stamps
t0 (and `performance.mark('studio-open-t0')` so a trace can be aligned).
Clear and enlarge the resource-timing buffer first
(`performance.clearResourceTimings(); performance.setResourceTimingBufferSize(10000)`)
— it was already full at 250 entries after a few minutes of use, so every
later fetch was invisible.

**Attribution.** A CPU profile alone (`Profiler.start`) says "React
reconciler" for most of the busy time with no app frame on the stack. Record a
trace too — `Tracing.start` with `devtools.timeline`,
`disabled-by-default-devtools.timeline`, `blink.user_timing`, `v8.execute`,
`toplevel` — and split each `RunTask` over 50 ms on the renderer main thread
(the pid/tid of the t0 mark) into exclusive time per child event: that is what
separated script from style, layout and paint. The profile's `startTime` and
the trace's `ts` share a clock, so profile samples can be bucketed per long
task. A temporary mark in a component body counts its renders. In dev builds
React 19 spends 100–180 ms per open in performance-track logging (`measure`,
`addValueToProperties`, `logComponentRender`) — real in these numbers, absent
in production; don't chase it.

**Traps:**

- **A minimized or covered window produces no frames**, and `Page.bringToFront`
  did not fix it here. Measure rAF for half a second before the click; under
  30/s, restore the window WITHOUT activating it — `ShowWindow(h, 4)` when
  `IsIconic`, then `SetWindowPos(h, HWND_TOPMOST)` and
  `SetWindowPos(h, HWND_NOTOPMOST)` with `SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE`
  — so the user's typing is not stolen. Discard any run whose rAF gap passed
  2 s: its first-frame time and its deferred paint work are fiction (one such
  run reported a 36 s "first frame").
- **Cold opens need a real restart** (kill the electron + electron-vite
  processes, relaunch, wait for the page, then ~40 s). A hot reload clears the
  renderer's module map but keeps main's caches, which is neither cold nor
  warm. Dev-build cold numbers swing ±0.5 s run to run: take several.
- **Seeking the preview exactly**: the Player has no seek control, but
  `TimelinePanel` receives `playback` as a prop. From any visible `.sticky`
  timeline element, walk `node[__reactFiber$…].return` until
  `memoizedProps.playback.seek` exists and call it with seconds (the same walk
  finds `memoizedProps.tl` for `select(clipId)`). Wait for the Player's visible
  `<video>` elements to reach `readyState ≥ 2` plus ~2.5 s for fonts before a
  clipped `Page.captureScreenshot` of `.bg-app-player .bg-black`.

## AI Models sweep: viewport emulation, and edits that drop the socket (2026-09-17, redesign P6)

The harness for the AI Models screen lives in the session scratchpad
(`p6/lib.mjs`, `sections.mjs`, `wan-download.mjs`, `wan-clip.mjs`, `codex.mjs`);
every section has `data-ai-section` / `data-ai-section-content` hooks, the
rail `data-ai-rail`, the local-model panels `data-local-section`, the provider
rows `data-provider-row`, the catalog accordion rows `data-catalog-provider`,
the Overview rows `data-runtime-row` / `data-storage-row` / `data-hardware-row`.
Three things learned:

- **Electron's page session has no `Browser.*` domain**, so
  `Browser.getWindowForTarget` / `setWindowBounds` fail, and a user32
  `MoveWindow` from PowerShell sized the window to a 32767-px height on this
  machine. Maximize the OS window once (`ShowWindow(SW_MAXIMIZE)` works) and
  emulate the small size with `Emulation.setDeviceMetricsOverride({ width:
  1280, height: 800, deviceScaleFactor: 1, mobile: false })`; clear the
  override for the maximized pass (1920×991 inner here).
- **A top-level `const` in `Runtime.evaluate` persists in the page's global
  lexical scope**, so the next evaluate that declares the same name throws
  "Identifier … has already been declared". Declare injected helpers with
  `var` under unique names, or wrap each expression in an IIFE.
- **Do not edit source while a live run is in flight.** A renderer HMR reload
  (any `src/renderer` / `src/features` edit, even a comment) closes the CDP
  socket with "Inspected target navigated or closed" and kills the driver
  mid-await; the main process — and a download it is running — carries on,
  so re-attach and read state through IPC (`downloadGetAll`) rather than
  restarting the work. A main-process edit would restart main and lose it.
