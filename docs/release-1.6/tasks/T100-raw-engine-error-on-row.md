# T100: A failed render shows the engine's raw error text on the row

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low (behind the row's Details button)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read and unit test.
The scheduler stores `outcome.error` exactly as the engine (Remotion, the bundler, the composition's own code) produced it, and `RenderItem` shows it under Details. An error thrown by the composition comes with its stack lines (`at Shot (http://localhost:3100/bundle.js:120:17)`). The rule "No raw error or stack trace reaches the screen" applies to the new scheduler.

## What a fix must achieve
The row shows a plain message (what failed and what to try); the full engine text, with any stack, goes to the log with the job id. Known engine errors keep their useful first line (for example "Could not find composition with ID ...").

## Done when
- [x] The expected-failure mark on "shows a plain message without the stack trace" (`src/main/services/render-queue/scheduler-error-text-review.test.ts`) is removed, and the test passes.
