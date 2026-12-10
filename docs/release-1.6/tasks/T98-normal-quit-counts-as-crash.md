# T98: A normal quit during a render counts as a crash

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low (two ordinary quits during one long render fail it with "The app closed twice during this render"; the restart spec even asserts this today)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), in the built app.
1. Quitting the app the normal way mid-render leaves the row `rendering`; the next launch treats it as a crash (`recoverAfterRestart`), so `restarts` becomes 1. A second normal quit during the same job marks it failed.
2. The two-close rule exists so one job that crashes the app cannot crash it on every launch; a normal quit (and later an update install) is not a crash.
3. Checked at the same time: no render process is left running after a normal quit.

## What a fix must achieve
On a normal quit, a running job is stopped and put back to waiting without counting a close, so it runs again from the start at the next launch. A real crash or kill still counts. `e2e/restart.spec.ts` stops asserting that a normal quit counts.

## Done when
- [x] `e2e/restart.spec.ts` expects restart count 0 for the job running at the normal quit
- [x] The expected-failure mark on "a normal quit mid-render puts the job back without counting a close" (`e2e/review-t12-quit.spec.ts`) is removed, and the test passes.
