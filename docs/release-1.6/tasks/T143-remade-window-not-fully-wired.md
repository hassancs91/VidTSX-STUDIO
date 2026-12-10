# T143: A re-made main window is not fully wired

Milestone: M6 · Type: fix · Depends on: T141 · Seriousness: low

## What is wrong
Worker 64 leftover from T141, filed by the orchestrator. After T141 the app makes a new main window when the old one is gone (a second launch, the tray's Open), but that new window is not fully wired:

1. `initSystemMonitor` and `initUpdater` keep the FIRST window they were given. After a re-made window the resource meter stops, and updater pushes (update available, waiting, install prompts) go to the destroyed window.
2. A close started by the page (`window.close()`) skips the close-to-tray / quit-question decision: the window is destroyed at once, where the window's X hides it to the tray or asks first.

## What a fix must achieve
- Every main-process service that pushes to "the main window" follows the current window: one place owns "the current main window", and no service holds a stale reference.
- A close started by the page goes through the same close decision as a user close.

## Done when
- [x] Unit tests for both, each with the normal case and a failure case (for example the window destroyed mid-push, which must not throw)
- [x] App test on the built app: after the main window is re-made, an updater push and a system-monitor push reach the new window
- [x] `npm run check` fully passes

## Result (worker 65)
- One owner: `src/main/services/main-window.ts` (`setMainWindow`, `getMainWindow`, `onMainWindowChange`, `sendToMainWindow`). app-main's `createMainWindow` registers every window it makes; a closed or destroyed window is forgotten. `sendToMainWindow` returns false instead of throwing when the window is gone or is destroyed during the send (logged as warn).
- `initSystemMonitor()` and `initUpdater()` take no window now. The monitor follows window changes (moves its hide/show listeners, pauses while hidden, keeps ticking when there is no window); the updater's `push` sends to the current window. The tray (`initBackground` getWindow) and the package-open push in app-main use the same owner. Per-request pushes to `event.sender` were left alone (they answer the asking page).
- Page close: Chromium closes a window its own script closes with no cancellable event in main, so the renderer entry replaces `window.close` (`src/renderer/utils/page-close-route.ts`) with the new IPC `background:window:close`; main (`services/background/page-close.ts`) calls `BrowserWindow.close()` on the page's window, so close to the tray and the quit question run as for the X.
- Unit tests: `main-window.test.ts`, `system-monitor.test.ts`, `updater/updater-window.test.ts` (re-made window gets the pushes; a window destroyed mid-push does not throw), `background/page-close.test.ts`, `ipc/background-handlers.test.ts` (2 new), `renderer/utils/page-close-route.test.ts`.
- App tests (`e2e/close-to-tray.spec.ts`, built app): the T141 test now destroys the window from main and checks that the re-made window (second launch, then tray Open) hears a resource-meter push and an updater state push; a new T143 test shows the page's `window.close()` asks the quit question with a render running (tray off) and hides to the tray with one notice (tray on). Both passed alone and in the check's smoke step (60/60).
- Check box open: `npm run check` (worker 65) passed types, dependency scan, secret scan and smoke 60/60, but unit tests failed on ONE test outside this task: `agent-sessions.test.ts` "survives many writes of one session at once" (EPERM on rename). It fails every run on this laptop now, also in isolation and with TEMP on C:; nothing it imports was changed. A repro of 20 concurrent renames onto one file needs 6-7 attempts here, and `writeJsonFile` allows 5 (RENAME_ATTEMPTS). Needs its own fix task.
- Check box closed by worker 66 after T144 fixed the agent-sessions rename test: `npm run check` at 79b1b1bb's content ALL PASS (types 24/8, unit 8164 tests, dependency scan, secret scan, smoke 60/60 incl. both T143 app tests).
