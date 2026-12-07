# T97: Finished renders are kept twice, and "cleared" lives in the window

Milestone: M2 · Type: fix · Depends on: none · Seriousness: medium-low (today only the screen's own button clears, so it works; any other caller of Clear finished, which the tray and the door will be, leaves the rows on screen)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), in the built app.
1. A finished render is stored as its `render_queue` row and again as a `render_history` row (the scheduler's `onDone` appends it).
2. `RenderScreen` merges the two in screen code: history entries whose file exists and whose path is not in the queue are shown as "Done" rows, unless their path is in a dismissed set kept in the window's `localStorage`.
3. So whether a finished render is cleared is decided by the window, not main: after `renderQueueClearFinished` from anywhere but the button, `renderQueueList` is empty but the Queue screen still lists the renders (seen: 8 of 8 "Done" rows stayed after clearing through the API). This breaks the Data modeling block (one fact in places that disagree) and the Separation block (a rule lives in the screen).

## What a fix must achieve
Main owns one record of what the Queue screen lists. Clearing finished rows through any caller removes them from every window and they stay removed after a restart; the window keeps no list of its own. Old history from 1.5.x either becomes queue rows once (a migration) or is shown in a clearly separate place.

## Done when
- [ ] A test of the rule without the screen: after Clear finished, main's list for the Queue screen holds no finished render
- [ ] The expected-failure mark on "finished rows cleared in main leave the Queue screen too" (`e2e/review-t12-queue-screen.spec.ts`) is removed, and the test passes.
