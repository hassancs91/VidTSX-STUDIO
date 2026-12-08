# T26: Quit and updates while rendering

Milestone: M4 · Type: build · Depends on: T24

## What to build
Quitting with jobs running asks first. If Windows shuts down, the running job returns to the queue on the next launch. Because a tray app rarely quits, the update confirm is also reachable from the tray, and an update never installs while a job is running unless the user says "install now". Plan step 4.

## Blocks
None

## Done when
- [x] Quit from the tray or the window with a job running asks; "keep rendering" cancels the quit
- [x] Quit with no job running quits at once
- [x] A ready update shows in the tray menu and opens the same confirm the app uses today
- [x] With a job running, the update waits; "install now" installs after a second confirmation that the job will restart
- [x] After an update installed over a waiting queue, the waiting jobs run on the next launch

## How to test
- Code tests: the quit decision, the update gate with and without running jobs.
- App test: in the packaged build, quit during a render (both answers); a ready update during a render waits.
- Do not use `app.exit()`: the normal quit sequence is what lets the updater install on quit.

## Needs from you
None

## Built (worker 40)
- Quit question: `src/main/services/background/quit-guard.ts` (pure decision + controller), `quit-prompt.ts` (native box), `quit-flow.ts` (glue for window close and app before-quit). Bypass: update installing, Windows session end.
- Tray: `install-update` entry ("Restart to install update X…") when an update is downloaded; it opens the window and the app's confirm (push `updater:open-confirm`).
- Update gate: `updater/update-install.ts` (waits unless force), `install-request.ts` (checks `{ force }`), confirm's second step "Work is still running" (Wait / Install now). Gate counts queue renders too.
- Tests: quit-guard, update-install, install-request, update-gate, tray-controller unit tests; `e2e/quit-and-update.spec.ts` (3 app tests). Packaged (dist/win-unpacked, deleted): window close + app.quit during a render with "Keep rendering" stayed, "Quit anyway" quit, relaunch ran the put-back job to done, idle quit went at once. A ready update during a render was proven in the unpackaged app test only (no update seam in a packaged build; no real feed).
