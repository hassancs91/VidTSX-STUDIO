# T20: Pause a render that is already running

Milestone: M3 · Type: build · Depends on: T13, T19

## What to build
Built only if the spike (T13) passed. A running render gets Pause and Resume on its row. While it is paused it uses no CPU and keeps its progress. Start now pauses the other running renders while its own job runs, and they resume when it ends. If the spike failed, this task is skipped and the Queue screen says that only the queue can be paused. Plan step 2.

## Blocks
None

## Done when
- [ ] Pause on a running render stops its progress and its CPU use; Resume continues from the same frame
- [ ] The finished file of a paused-and-resumed render has the same frame count as an unpaused one
- [ ] The stall guard and the frame timeout do not fail a paused render, however long the pause
- [ ] Start now pauses the running renders and resumes them when the forced job ends or is cancelled
- [ ] Cancelling a paused render ends it and leaves no suspended process behind
- [ ] Quitting the app with a paused render leaves no suspended process behind; the job returns to waiting on the next launch

## How to test
- Code tests: the pause state in the scheduler, the guard hold, resume after Start now, cancel while paused.
- App test: pause a render for two minutes, resume, play the result; force a second job during a render.

## Needs from you
None
