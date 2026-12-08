# T110: Queue rows at the smallest window cut off the file name and overlap

Milestone: M3 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by review T21 (worker 34, 2026-12-08), in the built app. At the smallest window the app allows (800 x 600, content 788 x 566) the Queue screen's rows do not fit the controls M3 added. A waiting row now carries the priority box, two move arrows, Start now and Cancel; a running row Pause and Cancel plus the engine badge ("Bundling composition..."). What is left for the file name is about 30-60 px, so it reads "revi..." or "review3...". The label line ("TSX Creator / Heavy / MP4 / 360p") wraps "TSX Creator" over two lines and its last items run underneath the priority box and the Bundling badge (text drawn over text), and the wait reason shrinks to "Waiting f...". At 1440 x 900 the same rows are fine. The (Screens) rule asks that nothing overflows, overlaps or is cut off at the smallest window.

## What a fix must achieve
At 800 x 600 every Queue row state (waiting with its order controls, running, running paused, waiting for disk, done) shows a readable file name (room for about 20 characters), a label line that never runs under another control, and the whole wait reason (wrapped is fine). For example: let the row wrap its controls to a second line below a breakpoint, or move the order controls under the name. 1440 x 900 keeps its look.

## Done when
- [x] Each row state above checked at 800 x 600 and 1440 x 900 in the built app; nothing overlaps or is cut off.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "T110: at the smallest window a waiting Queue row keeps its file name readable and its label line clear of the priority box" (`e2e/review-t21-screens.spec.ts`) is removed, and the test passes.
