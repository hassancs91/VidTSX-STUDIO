# T99: Retry keeps the restart count; a double Retry shows a running job as waiting

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read and unit tests on `src/main/services/render-queue/scheduler.ts`.
1. `retry` keeps the job's `restarts`. A job failed with "The app closed twice during this render" and retried by the user is failed again after ONE more close.
2. `retry` checks the row, then awaits `freshOutputPath`, then writes it back from the copy read before the wait. Two retries of one row at once (a double click) both pass the checks; the first starts the render, the second overwrites the row with `queued` and a new output path. One render runs (good), but the row says "Queued" while it renders.

## What a fix must achieve
A retry is a fresh attempt: its restart count starts at 0. A second retry of a row that is already waiting or rendering is refused with the usual plain message and changes nothing.

## Done when
- [ ] The expected-failure marks on "a retried job starts with a clean restart count, so one later close puts it back instead of failing it" and "two retries of one row at once start one render and the row says rendering" (`src/main/services/render-queue/scheduler-retry-review.test.ts`) are removed, and the tests pass.
