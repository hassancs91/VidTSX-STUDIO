# T138: Retry on a refused command fails at once and never asks again

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by worker 55 (review T41, in the built app). A command job the user answered No to, or whose ask timed out after 24 hours, shows Retry on its Queue row. Retry succeeds, the job goes back to waiting, starts, and fails within a moment with "This command is not approved for this folder." No ask appears (`ownCommandsAsks` is empty). The retried row keeps no `approvalAskedAt` (`job-records.ts` `retriedRecord`), so the scheduler starts it and the runner's gate refuses it (`run-command-job.ts`). The same happens to an approved command whose approval was removed in Settings. So the in-app Retry can never lead to the approval (D9) the job needs: a user who pressed No by mistake, or missed the 24 hours, can only ask the outside caller to send it again.

## What a fix must achieve
Retry on a command job whose command is not approved puts it back as waiting for the user's answer (the in-app ask and, with the window hidden, the tray notice), with a fresh 24 hours; an approved one runs as before. Nothing from outside gains a way to approve.

## Done when
- [x] Retry on a refused or timed-out command asks for approval again; an approved command's Retry runs at once
- [x] The expected-failure mark on "T138: Retry on a refused command asks for approval again" (e2e/review-t41-command-retry.spec.ts) is removed, and the test passes.

## Done (worker 56)
- Retry re-checks a command job with the run-time gate (`retryNeedsApproval` in render-queue/index.ts, `needsApproval` in retry-job.ts): not approved -> back to waiting with `approvalAskedAt` = now (fresh 24 h; the existing approval watch shows the in-app ask and, with the window hidden, the tray notice); approved -> runs at once; the check failing -> asks. An old ask time is never carried into a retry. Nothing from outside gains a way to approve: only the app's Approve writes an approval.
- Tests: render-queue/retry-approval.test.ts (ask, run, check fails, no old ask time), e2e/review-t41-command-retry.spec.ts (mark removed; built app: No, Retry, the ask is back with waitReason "approval").
