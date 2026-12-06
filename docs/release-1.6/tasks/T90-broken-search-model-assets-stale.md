# T90: A damaged search model never reaches the Assets screen

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (search still works by words; the Assets screen contradicts itself or says nothing)

## What is wrong
Found by review T05 (worker 18, 2026-12-06, installed app on the Vagon T4, 20 MB truncated multilingual-e5-small copy). T89's fix holds in main (status `modelBroken: true`, no build retries, plain Settings row), but:
1. When the runtime marks the model broken (a failed build, or the first search), it pushes no `status` event and no `vectors` event (`buildAndRecord` skips a null result). An Assets screen that is already open keeps the status it read at start: the chip's tooltip reads "Library search: Smart (auto) — words + meaning · vectors building 0 / 0 · this search ran words only: the search model is damaged — download it again" for as long as the screen lives.
2. After a restart or reload the status is `mode: basic`, and `searchMarkerView` returns no chip in Basic mode, so nothing on Assets says the search model is damaged or what to do (only the Settings window's Library search row does).

## What a fix must achieve
Marking the model broken pushes the new status to the renderer. The Assets screen shows a chip (or a line) while the model is broken, whose text says Smart search is off because the search model is damaged and to download it again (AI Models), on a fresh start as well as on an open screen.

## Done when
- [x] The Assets screen shows the damaged-model hint after a restart (test on the hint view)
- [x] The expected-failure marks on "the failed build pushes a status event that says the model is broken" and "a search that first hits the load failure pushes the broken status" (`src/main/services/library-search/search-runtime-broken-push-review.test.ts`) are removed, and the tests pass.
- [x] The expected-failure mark on "shows a chip (words only) when the search model is broken" (`src/features/asset-library/services/search-feedback-broken-review.test.ts`) is removed, and the test passes.

## Fix (worker 19, 2026-12-06)
- Main: `LibrarySearchRuntime.markBroken()` (used by both the failed build/sync and the first search that hits the load failure) pushes one `status` event the first time the (library, model) is marked broken; a broken status always reports `building: false` (the run that found the damage is still ending when the push is read). Repeated polls and searches push nothing more.
- Assets: `searchMarkerView` shows the chip while `modelBroken` is set, in any mode (so on a fresh start, where the mode is Basic, too): the muted "Basic" chip, whose tooltip (now also its aria-label) reads "Library search: Basic (the search model is damaged — download it again) — words only · smart search is off until the search model is downloaded again (AI Models)".
- Tests: both runtime review tests and the chip review test pass as normal tests; new "pushes the broken status once, not building" and "the damaged-model hint on Assets after a restart" (`search-feedback.test.ts`).
- Not checked in the running app: the laptop has no damaged model and models are not to be touched here. Re-check on the Vagon machine when convenient (Hasan: can wait): with the 20 MB truncated e5 copy, an Assets screen that is open when the damage is found switches to the muted "Basic" chip with the damaged-model tooltip, and after a restart the chip is there.
