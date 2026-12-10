# T113: `npm run check` unit step is red: T107's expected-failure test passes on retry

Milestone: M3 · Type: fix · Depends on: none · Seriousness: high (the check gate is red for every worker)

## What is wrong
Found by review T21 (worker 34, 2026-12-08) running `npm run check` on 8ae217d0. The unit step runs vitest with `--retry=2`. In `src/main/services/render-queue/pause-m3-review.test.ts`, the expected-failure test "a pause never suspends a process id the job used for a process that has already ended" (T107) installs the spawn hook with `trackJobSpawns`, which installs only once per process (`job-context.ts`: `if (installed) return false`). On its first try the test fails as expected; vitest then retries it, the second `trackJobSpawns` call does nothing, the new pauser never hears the spawn, `rootsSeen` stays empty, the test passes, and `it.fails` reports "Expect test to fail". Same result in the full run (twice) and with the file alone plus `--retry=2`; without `--retry` it fails as expected. So the check's unit step fails on every run, which hides any real failure behind a known red step.

## What a fix must achieve
The test fails for T107's reason on every try, including vitest's retries (for example: install the hook once for the file in `beforeAll` and route spawns to the current test's pauser, or give `job-context` a test-only way to swap the listener). The product code's behaviour does not change.

## Done when
- [x] `npx vitest run src/main/services/render-queue/pause-m3-review.test.ts --retry=2` reports every test there as an expected failure.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "a pause never suspends a process id the job used for a process that has already ended" stays until T107 removes it; with this task's change the check's unit step passes with the mark in place (T107's own last box then removes it).
