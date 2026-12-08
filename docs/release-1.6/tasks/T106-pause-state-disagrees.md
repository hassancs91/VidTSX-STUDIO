# T106: Quick Pause, Resume, Pause can leave a render suspended while the queue thinks it runs

Milestone: M3 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by review T21 (worker 33, 2026-12-08), code read and unit test. `RunningPauses.pause` marks the job paused, then waits for the engine; on a failure it deletes the mark. When the user clicks Pause, Resume, Pause quickly and the first suspend fails (T105 makes failures common), the first failure deletes the mark the SECOND Pause set. The second suspend then succeeds: the processes are suspended, the pauser says paused, the stall guard is held, but the scheduler's mark is gone. The row shows Pause instead of Resume, Start now and quit do not resume it, and with the stall guard held nothing ever fails the render: the lane stays blocked until the user cancels.

## What a fix must achieve
The scheduler's paused mark and the processes' real state always agree after any sequence of Pause / Resume / Start now / cancel, including failed steps. An older step's failure never undoes a newer step's mark.

## Done when
- [ ] Pause, Resume, Pause in quick succession with the first suspend failing ends with the queue's mark matching the processes.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "Pause, Resume, Pause in quick succession with the first suspend failing: the queue and the processes agree" (`src/main/services/render-queue/pause-m3-review.test.ts`) is removed, and the test passes.
