# T101: A queue listener that throws is swallowed with no log line

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read and unit test.
`createWindowEmitter` (`src/main/services/render-queue/queue-emitter.ts`) catches every error from an in-process listener (agent renders today; tray and door later) and drops it. A broken listener fails silently, against the Structured logs rule.

## What a fix must achieve
A listener error is logged at error level with the event name and the error detail, and the other listeners and the windows still get the event.

## Done when
- [ ] The expected-failure mark on "logs a listener that throws, and still tells the other listeners" (`src/main/services/render-queue/queue-emitter-review.test.ts`) is removed, and the test passes.
