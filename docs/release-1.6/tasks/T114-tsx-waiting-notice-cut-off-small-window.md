# T114: The TSX Creator's waiting notice is cut off at the smallest window

Milestone: M3 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by review T21 (worker 36, 2026-12-08), in the built app on 714b4101. When one of the open TSX Creator project's renders waits in the queue, the preview toolbar shows the waiting notice ("Waiting for a free place (renders at once)") and its Start now (WaitingRenderNotice, T19). At 1440 x 900 it fits. At the smallest window the app allows (800 x 600, content 788 x 566) the preview panel is about 190 px wide: the toolbar's content is 610 px, so the notice and Start now sit outside the panel (Start now ends at x = 872 in a 788 px window, the toolbar ends at x = 538). The user cannot see why the render waits or press Start now there; they have to open the Queue screen. (The toolbar's Render button was already past the edge before M3; the notice adds about 270 px to the same row.) Studio's notice fits at both sizes. The (Screens) rule asks that nothing is cut off at the smallest window.

## What a fix must achieve
At 800 x 600, with a waiting render of the open project, the notice's reason (shortened or wrapped is fine, the full text in a tooltip) and its Start now are inside the preview panel and can be clicked and reached by Tab. For example: let the toolbar wrap to a second line, or put the notice on its own line under the tabs below a breakpoint. 1440 x 900 keeps its look.

## Done when
- [ ] Checked at 800 x 600 and 1440 x 900 in the built app; the notice and Start now are visible and work.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "T114: at the smallest window the TSX Creator keeps the waiting notice and Start now inside the preview panel" (`e2e/review-t21-notice-states.spec.ts`) is removed, and the test passes.
