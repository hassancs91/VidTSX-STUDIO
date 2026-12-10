# T117: Quit and update words promise a restart that work from a flow, Studio or the builder never gets

Milestone: M4 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07. The quit question (`quit-guard.ts` `quitQuestion`) says "A stopped render goes back to the queue and starts again from the beginning the next time you open VidTSX Studio." The update's second step (`UpdateInstallConfirm.tsx`, "Work is still running") says "Install now stops it. A stopped render goes back to the queue and starts again from the beginning after the update." Both count every running queue job, including attached jobs (T22/T23: a flow's render, a media render, builder / Studio shot stills). An attached job is not run again: on the next launch `recover.ts` fails it with ATTACHED_GONE ("The app closed before this job finished. Start it again from where it was started"). So a user who quits or installs during a flow render is told it will resume, and it does not; the flow step fails. The busy step also lists "AI generation job" and "download" blockers (update-gate.ts) and then speaks only of renders. Seen live: the busy step at 1440×900 and 800×600 shows exactly that text.

## What a fix must achieve
The words match what happens: renders started from the Queue screen (or the door) go back to the queue; work a flow, Studio or the builder started must be started again from there; other blockers (AI generation, downloads) are described truthfully or not promised anything. The counts may be split (the question can be given the running jobs, not only a number). Behaviour of the quit and the install is unchanged.

## Done when
- [x] The quit question and the "Install now" step do not promise a restart to attached work, and say what happens to it.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure marks on "the quit question does not promise every stopped render a restart" and "the update's \"Install now\" step does not promise every stopped render a restart" (`src/main/services/background/quit-text-m4-review.test.ts`) are removed, and the tests pass.

## Fix (worker 42, 2026-12-08)
- `quit-guard.ts` `quitQuestion(RunningWork | number)`: queue renders "go back to the queue and start again"; renders a flow, Studio or the builder started "are not restarted: start it again from the flow, Studio or the builder"; a bare count says both. `render-queue` `peekRunningWork()` gives the split ({queue, attached}); quit-flow asks with it (guard still decides on the total, behaviour unchanged).
- `UpdateInstallConfirm.tsx` busy step: Queue-screen renders run again after the update; a flow/Studio/builder render, an AI generation or a download is not resumed: start it again after the update.
- Tests: quit-guard.test.ts (three splits), quit-text-m4-review.test.ts marks removed, e2e/quit-and-update.spec.ts checks the new words.
- `npm run check` (worker 42, 2026-12-08, tree with T117-T120): types PASS, unit tests PASS (7714 passed, 0 expected fail), secret scan PASS, smoke PASS (34 app tests incl. quit-and-update with the new busy-step words), dependency scan FAIL only on T93's GHSA-343g-5v7x-x325 and GHSA-5qxq-cgm8-6j7r.
