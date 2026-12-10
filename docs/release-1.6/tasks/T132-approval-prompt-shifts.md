# T132: The approval prompt can switch to another command under the user's click

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by worker 51 (review T40), read from the code (not run: the worktree has no renderer build). `CommandApprovalPrompt.tsx` picks the shown ask by its position (`asks[index]`), not by job id. With three asks waiting and the user on "2 of 3", an outside caller who cancels the first ask through the door (allowed, D10) moves the third ask into position 2: the box now shows a different command while the user is reading or about to press Approve, and the click approves that one. A new ask arriving shows no sign either. The Queue row buttons are tied to their job and do not have this problem.

## What a fix must achieve
The prompt holds on to the job id the user is looking at; when that ask goes away the prompt says so and does not move to another ask under the cursor. When the shown command changes for any reason, Approve is disabled for a moment (about a second) so a click already on its way cannot land on the new one.

## Done when
- [x] First, an app test that shows the switch on today's code (three asks, Next to the second, cancel the first through the door, the prompt now shows the third), marked expected-failure. *(Worker 52: e2e/own-command-approval-switch.spec.ts, commit 7f32254f; unmarked it failed at the check that the prompt still shows the second ask, receiving the third's id.)*
- [x] After the fix that test shows the prompt keeps the second ask (or says it is gone) and Approve is not live on a command that just appeared; the mark is removed and the test passes.
