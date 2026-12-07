# T103: The main window has no minimum size

Milestone: M2 · Type: fix · Depends on: none · Seriousness: low (app-wide, older than M2)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), in the built app.
The main window reports a minimum size of 0×0 and can be dragged down to 200×200, where the Queue screen (and every other screen) is cut off: only part of one row and the sidebar show. The Screens block checks each screen "at the smallest window the app allows", which today is no limit. At 800×600 the Queue screen fits.

## What a fix must achieve
The main window has a minimum size at which every screen still works (no overflow, nothing cut off). 800×600 is the working default unless a screen needs more.

## Done when
- [ ] The expected-failure mark on "the main window cannot be made smaller than 800 by 600" (`e2e/review-t12-queue-screen.spec.ts`) is removed, and the test passes.
