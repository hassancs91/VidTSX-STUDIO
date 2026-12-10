# T20: Pause a render that is already running

Milestone: M3 · Type: build · Depends on: T13, T19

## What to build
Built only if the spike (T13) passed. A running render gets Pause and Resume on its row. While it is paused it uses no CPU and keeps its progress. Start now pauses the other running renders while its own job runs, and they resume when it ends. If the spike failed, this task is skipped and the Queue screen says that only the queue can be paused. Plan step 2.

## Blocks
None

## Done when
- [x] Pause on a running render stops its progress and its CPU use; Resume continues from the same frame
- [x] The finished file of a paused-and-resumed render has the same frame count as an unpaused one
- [x] The stall guard and the frame timeout do not fail a paused render, however long the pause
- [x] Start now pauses the running renders and resumes them when the forced job ends or is cancelled
- [x] Cancelling a paused render ends it and leaves no suspended process behind
- [x] Quitting the app with a paused render leaves no suspended process behind; the job returns to waiting on the next launch

## How to test
- Code tests: the pause state in the scheduler, the guard hold, resume after Start now, cancel while paused.
- App test: pause a render for two minutes, resume, play the result; force a second job during a render.

## Needs from you
None

## Result (worker 32, 2026-12-08)
- Main: `job-context.ts` (each queue job runs in an AsyncLocalStorage context; `child_process.spawn` wrapped once records each job's processes), `process-suspend.ts` (NtSuspendProcess / NtResumeProcess in one PowerShell call; SIGSTOP/SIGCONT elsewhere), `job-pauser.ts` (suspends a job's process trees, suspends what a paused job starts, resumes exactly what it suspended), `running-pauses.ts` + `pause-commands.ts` (scheduler side: Pause/Resume, Start now pauses the other heavy renders and resumes them when it ends, resume before cancel and quit, pause-casualty rule), stall guard `isHeld` (clock stopped while paused). `retry-job.ts` split out of the scheduler.
- IPC `render:queue:pause-job` / `render:queue:resume-job`; row shows "Paused at N%" with Pause / Resume (`data-queue-pause-job`, `data-queue-resume-job`, `data-render-paused`).
- App test `e2e/pause-render.spec.ts` (15 s pause in the check). Long run: `PAUSE_RENDER_SECONDS=360 PAUSE_RENDER_TIMEOUT_SECONDS=60` passed (7.1 min): a 6-minute pause against a 60 s frame timeout and the 5-minute stall threshold, no stall, no casualty, 1800 / 1800 frames like the plain render.
