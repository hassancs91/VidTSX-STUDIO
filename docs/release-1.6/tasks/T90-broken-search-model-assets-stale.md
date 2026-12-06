# T90: A damaged search model never reaches the Assets screen

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (search still works by words; the Assets screen contradicts itself or says nothing)

## What is wrong
Found by review T05 (worker 18, 2026-12-06, installed app on the Vagon T4, 20 MB truncated multilingual-e5-small copy). T89's fix holds in main (status `modelBroken: true`, no build retries, plain Settings row), but:
1. When the runtime marks the model broken (a failed build, or the first search), it pushes no `status` event and no `vectors` event (`buildAndRecord` skips a null result). An Assets screen that is already open keeps the status it read at start: the chip's tooltip reads "Library search: Smart (auto) — words + meaning · vectors building 0 / 0 · this search ran words only: the search model is damaged — download it again" for as long as the screen lives.
2. After a restart or reload the status is `mode: basic`, and `searchMarkerView` returns no chip in Basic mode, so nothing on Assets says the search model is damaged or what to do (only the Settings window's Library search row does).

## What a fix must achieve
Marking the model broken pushes the new status to the renderer. The Assets screen shows a chip (or a line) while the model is broken, whose text says Smart search is off because the search model is damaged and to download it again (AI Models), on a fresh start as well as on an open screen.

## Done when
- [ ] The Assets screen shows the damaged-model hint after a restart (test on the hint view)
- [ ] The expected-failure marks on "the failed build pushes a status event that says the model is broken" and "a search that first hits the load failure pushes the broken status" (`src/main/services/library-search/search-runtime-broken-push-review.test.ts`) are removed, and the tests pass.
- [ ] The expected-failure mark on "shows a chip (words only) when the search model is broken" (`src/features/asset-library/services/search-feedback-broken-review.test.ts`) is removed, and the test passes.
