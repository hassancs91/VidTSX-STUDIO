# T126: No test forces the Outside access row's loading and error states

Milestone: M5 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20. CLAUDE.md's rule (Screen states) asks that every screen that loads data shows a loading, an empty and an error state, and that tests force each one. `OutsideAccessRow.tsx` has a loading state ("Loading outside access…") and a load-error state with "Try again", but no test forces either (the e2e specs only reach "ready"; the busy-port problem line is covered). The states exist and look right in the code, so there is no failing test to mark: the missing piece is the tests themselves.

## What a fix must achieve
Tests force the row's loading state (a slow or pending `doorStateGet`) and its load-error state (a failed `doorStateGet`, then Try again recovers), for example through an e2e stand-in for the IPC reply or a component test.

## Done when
- [ ] A test forces the loading state and sees it.
- [ ] A test forces the load-error state, sees the plain message, and Try again recovers.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
