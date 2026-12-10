# T136: Moving back to an ask read before makes Approve live at once

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by worker 53 (review T40), run in the built app. T132 holds Approve for about a second whenever the shown command changes. `useShownAsk` keeps only the last ask that became ready (`readyId`): with ask A ready, Next to B and Next again before a second passes brings A back with Approve live at once, although the shown command just changed twice. A double press meant for Next and a click on its way land on a command that appeared a moment ago.

## What a fix must achieve
Every change of the shown command (Next, Show the next, a notification's click, back to an ask read before) holds Approve for the same moment; it goes live only after the shown command has stayed the same for that long.

## Done when
- [x] Approve is held after any change of the shown command, including back to one read before
- [x] The expected-failure mark on "T136: moving back to an ask read before still holds Approve for a moment" (e2e/review-t40-screens.spec.ts) is removed, and the test passes.
