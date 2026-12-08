# T107: Pause can suspend an unrelated program that reused a dead render helper's process id

Milestone: M3 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by review T21 (worker 33, 2026-12-08), code read and unit test. `job-context.ts` reports every process a job spawns, and `job-pauser.ts` keeps those ids as the job's roots until the job ends; it never learns that a process ended. A long render or Studio export starts many short processes (ffprobe, the compositor, helpers). Windows reuses process ids, so a later Pause can pass a dead helper's id that now belongs to another program (one of the user's own apps), and `process-suspend.ts` suspends it and everything below it (by parent id) until Resume.

## What a fix must achieve
A pause suspends only processes that are still the job's own: ids of ended processes are dropped when they end (for example on the child's exit event), and a process that merely carries a reused id is never suspended.

## Done when
- [x] A pause never passes the id of a job process that has already ended.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "a pause never suspends a process id the job used for a process that has already ended" (`src/main/services/render-queue/pause-m3-review.test.ts`) is removed, and the test passes.
