# T134: Keyboard focus drops to the page when the shown ask goes away

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by worker 53 (review T40), run in the built app. With keyboard focus on the approval prompt's Approve (or Don't run), when that ask is answered on its Queue row or cancelled through the door, the prompt shows "no longer waiting" and disables both buttons; the focused button becomes disabled and focus falls to the page body. A keyboard user has to Tab from the top of the app again (about 15 stops) to reach "Show the next". A new ask appearing is also not announced (the box is a plain region, not a live one).

## What a fix must achieve
When the shown ask goes away, focus that was in the prompt stays in the prompt (for example moves to "Show the next"). A new ask appearing is announced to screen readers without stealing focus.

## Done when
- [x] Focus stays inside the prompt when the focused ask goes away
- [x] A new ask is announced (polite live region or equivalent)
- [x] The expected-failure mark on "T134: when the shown ask goes away, keyboard focus stays in the approval prompt" (e2e/review-t40-screens.spec.ts) is removed, and the test passes.
