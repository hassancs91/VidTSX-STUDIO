# T117: Quit and update words promise a restart that work from a flow, Studio or the builder never gets

Milestone: M4 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07. The quit question (`quit-guard.ts` `quitQuestion`) says "A stopped render goes back to the queue and starts again from the beginning the next time you open VidTSX Studio." The update's second step (`UpdateInstallConfirm.tsx`, "Work is still running") says "Install now stops it. A stopped render goes back to the queue and starts again from the beginning after the update." Both count every running queue job, including attached jobs (T22/T23: a flow's render, a media render, builder / Studio shot stills). An attached job is not run again: on the next launch `recover.ts` fails it with ATTACHED_GONE ("The app closed before this job finished. Start it again from where it was started"). So a user who quits or installs during a flow render is told it will resume, and it does not; the flow step fails. The busy step also lists "AI generation job" and "download" blockers (update-gate.ts) and then speaks only of renders. Seen live: the busy step at 1440×900 and 800×600 shows exactly that text.

## What a fix must achieve
The words match what happens: renders started from the Queue screen (or the door) go back to the queue; work a flow, Studio or the builder started must be started again from there; other blockers (AI generation, downloads) are described truthfully or not promised anything. The counts may be split (the question can be given the running jobs, not only a number). Behaviour of the quit and the install is unchanged.

## Done when
- [ ] The quit question and the "Install now" step do not promise a restart to attached work, and say what happens to it.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure marks on "the quit question does not promise every stopped render a restart" and "the update's \"Install now\" step does not promise every stopped render a restart" (`src/main/services/background/quit-text-m4-review.test.ts`) are removed, and the tests pass.
