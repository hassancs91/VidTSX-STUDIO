# T89: A broken library-search model shows raw engine text and "building 0 / 0" forever

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (search still works by words; the user is never told why Smart stopped or how to fix it)

## What is wrong
Found by review T05 (worker 16, 2026-12-06, real app on the Vagon T4). The multilingual-e5-small `model_quantized.onnx` was moved aside and a 20 MB copy put in its place (restored afterwards).
1. The Assets search marker reads "Basic" and its tooltip says "… vectors building 0 / 0 · this search ran words only: Load model from C:\…\model_quantized.onnx failed:Protobuf parsing failed." Raw engine text and a path reach the screen.
2. `librarySearchStatus` keeps answering `modelDownloaded: true`, mode Smart, `building: true` with 0 / 0, and nothing on any screen says the model is broken or offers to download it again.
3. Each status poll or search starts a new build that fails the same way (one warn line each: 43 lines in a minute of polling).

## What a fix must achieve
A model that fails to load is reported as broken: the status says so (not "building"), the marker's tooltip says in plain words that smart search is off because the search model is damaged and should be downloaded again, and builds are not retried until the model changes. The log keeps the engine's detail once.

## Done when
- [x] A test: after a model-load failure, status no longer reports building and a second status call does not start another build
- [x] The expected-failure mark on "the tooltip carries no raw engine text or file path" (`src/shared/library-search-text-review.test.ts`) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
`LibrarySearchRuntime` marks the (library, model) broken when a build or a search fails with an onnxruntime model-load error (`isModelLoadFailure`). While broken, status answers `mode: basic`, `modelBroken: true`, never building, and starts no build (status polls, searches and index writes alike); searches run words only with the plain reason "search model damaged" and never ask the engine. A download (or delete) of the model lifts the mark. The tooltip and the Settings label say in plain words that the search model is damaged and to download it again; any other engine text in `degraded` is replaced by a plain reason (`plainDegradedReason`).

## Re-check on the Vagon GPU machine
- With the 20 MB truncated e5 copy: the Assets marker tooltip says the search model is damaged and to download it again, status reports `modelBroken: true` and is not "building", the log has one warn line in a minute of polling, and downloading the model again brings Smart back.

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- Mostly PASS, in the installed app (newuser18's own profile, 20 MB truncated e5 copy, real file moved aside to C:/vidtsx/r18/aside): status `mode: basic, modelBroken: true`, `building: false` over a minute of polling; searches run words only with `degraded: "search model damaged"`; one "Library search vector sync failed" warn line in total; the Settings window row reads "Now: Basic (the search model is damaged — download it again) · vectors no vectors yet"; `embeddingModelDownload` brought Smart back (51/51, chip "Smart").
- Finding T90: the Assets screen that was open when the damage was found keeps the start-up status — tooltip "Library search: Smart (auto) — words + meaning · vectors building 0 / 0 · this search ran words only: the search model is damaged — download it again"; after a restart (or reload) the status is Basic, so the Assets chip is hidden and nothing on Assets says the model is damaged.
