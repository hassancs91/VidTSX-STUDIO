# T18: Pause and resume the queue

Milestone: M3 · Type: build · Depends on: T14

## What to build
One button on the Queue screen pauses the queue: no new job starts and the running one finishes. Resume carries on in order. The paused state survives a restart. Plan step 2, decision D7.

## Blocks
None

## Done when
- [ ] With the queue paused, the running job finishes and the next one does not start
- [ ] Resume starts the next job at once
- [ ] Paused is still paused after a restart, and the screen says so
- [ ] A job added while paused waits, and its row gives "paused" as the reason
- [ ] Light jobs are held by the pause as well

## How to test
- Code tests: the pause flag in the scheduler, persistence, jobs added while paused.
- App test: pause during a render with two waiting, watch it stop after the first; restart; resume.

## Needs from you
None
