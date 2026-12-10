# T145: Queue screen misses its empty state after "Clear completed" under load

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
The orchestrator's final check, filed by the orchestrator. In the orchestrator's full `npm run check` at 61ab92d8 the smoke step failed 59/60 on `e2e/render-queue.spec.ts:66` "renders run from the main-process queue and every window sees them": after clicking "Clear completed", line 165 `expect(page.locator('[data-queue-state="empty"]').filter({ visible: true })).toBeVisible()` failed (the rows were gone, line 164 passed). Run alone the spec passed 3/3 (logs `D:\tmp-orch\check-final.log` and `D:\tmp-orch\rq-1..3.log`), so it fails only under full-suite load.

## What a fix must achieve
- Find the real cause first: a product race (the Queue screen's state derivation can sit in a non-empty/loading state after the last row is cleared, or a stale page/count push arrives after the clear) or only a test timing issue.
- A product race is fixed in the product with a unit test for it; a pure test timing issue is fixed by waiting on the right signal (no blind sleeps, no raised timeouts without a reason).

## Done when
- [x] The cause is written in this file
- [x] The fix plus a test
- [x] The spec passes 5 times in a row alone
- [x] `npm run check` fully passes (smoke 60/60)

## Cause (worker 67)
Test timing, not a product race. The Queue screen's state is correct: `data-queue-state="empty"` exists only when the screen holds no rows, and after "Clear completed" one row was still there: the `bad` job, waiting or running, which Clear completed rightly keeps.

How it got there: the step "Retry the failed job ... it runs again (and fails again)" waited for `row(page, bad)` to show `error`. That row already showed `error` from BEFORE the retry, and only changes once this window reads the queue again after main's change push. Under load the other window can show the retry while `page` still shows the old `error`, so the wait passed at once, the app was closed with the retried job still waiting/running (a normal quit puts it back to waiting, T98), the next launch ran it again, and at "Clear completed" it was still waiting or running.

Proof: with that wait removed (as a stale pass behaves), the spec fails with the exact signature of the orchestrator's run: line "rows gone" passes, the empty-state wait finds no element, and main's list before the clear was `bad: queued, second: done, first: done` (D:\tmp-w67\diag4.log). Without load the stale pass did not happen in 2 runs (diag1/diag3), matching "fails only under full-suite load". Main has no automatic retry and the screen's reads drop overtaken replies (seq), so no other path leaves a row behind.

## Fix (worker 67)
`e2e/render-queue.spec.ts`: after the other window shows the retry (so main has taken it), wait on main's own record (`listJobs` poll until `bad` is `error`, 120 s as before), then the row (15 s: main is already there, only the window's next read is needed). Before "Clear completed" the test now asserts main has nothing waiting or running, so a repeat names the real cause instead of a missing empty state. No product change: Clear completed keeping a waiting/running row is correct (covered by `clear-finished.test.ts`).

## Verification (worker 67)
- `npx playwright test e2e/render-queue.spec.ts` alone: 5/5 passed in a row (D:\tmp-w67\rq-1..5.log, 1.1 m each).
- `npm run check`: ALL PASS - types baseline, unit 880 files / 8164 tests, dependency scan, secret scan, smoke 60/60 (17.5 m) (D:\tmp-w67\check1.log).
