# T115: The Queue screen shows old rows as current when a re-read fails

Milestone: M3 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T21 (worker 36, 2026-12-08), in the built app on 714b4101 with the list call forced to fail. The Queue screen shows its error state ("The render queue could not be read." with Try again) only while it has no rows (RenderScreen.tsx shows `loadState` only when `displayJobs` is empty). Once rows are shown, a failed re-read (after a change event, or the 30 s resync) sets `loadState` to error but the screen keeps the old rows and says nothing. In the test two renders were cancelled while the reads failed: the screen kept showing one as rendering and one as waiting, with Pause, Start now and the order controls still offered on jobs that no longer run. The behaviour dates from M2's queue screen, but M3 put action buttons on those rows (Start now, Pause, move, priority), so a stale row now invites actions on a job that has changed. The (Screen states) rule asks for an error state the user can see.

## What a fix must achieve
When a re-read fails while rows are shown, the screen says so in plain words (for example the queue notice bar: "The render queue could not be read. The list may be out of date." with Try again), and clears it when a read succeeds. Rows may stay, marked or not, but the user is told they may be old. Nothing raw (the thrown text) reaches the screen; the failure is logged.

## Done when
- [x] A failed re-read with rows shown shows the message; a good read clears it.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "T115: when a re-read of a Queue screen with rows fails, it says so instead of showing the old rows as current" (`e2e/review-t21-notice-states.spec.ts`) is removed, and the test passes.
