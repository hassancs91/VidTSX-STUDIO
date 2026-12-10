# T135: The approval prompt's terms and count are low contrast

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by worker 53 (review T40), measured in the built app. The prompt's terms ("After a yes, only this exact command ... Unanswered, it fails at <time>.") and its "1 of 2" count use `text-text-dim` on the prompt's surface: 2.96:1, under the 4.5:1 needed for 10-11 px text. The terms are what the user agrees to; the fail time is only shown there.

## What a fix must achieve
Every enabled text in the approval prompt reaches at least 4.5:1 against its background (for example `text-text-secondary` for the terms and the count), at the same look otherwise.

## Done when
- [x] The terms and the count reach 4.5:1
- [x] The expected-failure mark on "T135: every text in the approval prompt has at least 4.5:1 contrast" (e2e/review-t40-screens.spec.ts) is removed, and the test passes.
