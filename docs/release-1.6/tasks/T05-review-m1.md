# T05: Review milestone 1

Milestone: M1 · Type: review · Depends on: T01, T02, T04

## What to review
MOSS-Image against plan step 0 and decision D1. Try: a companion file deleted after download, a truncated model file, a prompt of several thousand characters, a non-square size, cancelling mid-generation, and a second model generating right after. Confirm the other image families still generate (one SD 1.5 image and one FLUX.2 Klein image).

## Blocks to check
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.

## Review (worker 11, 2026-12-05) — partial
- Read: plan step 0 and sections 8-12, T00-T04, T44-T74 task files, the code diff 33dcc9d7..896bff2e (MOSS family/registry/fit/floor/preflight/runner, check scripts, package.json overrides, Remotion follow-on changes).
- `npm run check` at 896bff2e (PowerShell, TEMP on D:): all PASS — types 24/8 = baseline, 7224 tests passed (no retries used), dependency scan 0 serious / 19 allowlisted (tar), secret scan 0, smoke PASS.
- Checked without findings: all @remotion/* in the lockfile at 4.0.548; Remotion's new ffmpeg still has rawvideo/png/libx264/aac/pcm_s16le encoders and image2pipe/wav/mp4/webm muxers (filter-pack analysis feed); remotion-temp-scope still matches the new assets folder name; no Electron APIs removed in 42 used in src/main; tar extraction now uses pipeline() (corrupt archive fails instead of hanging); truncated model output maps to the "incomplete or corrupt" message.
- Screens (partial): built app on its own profile, AI > Image > All models at 1440x900 and 960x600: MOSS Q4 card "12 GB GPU · CPU offload · Tested", the measured-time hint and Licence Apache-2.0 readable, no horizontal overflow. The app sets no minimum window size.
- Findings (fix tasks): T76 medium, T77 low-medium, T80 low, T78 low, T79 low. Separation and Structured logs hold for the new code (fit-floor is pure in shared; refusals are logged by handleImageGenerate's log.warn). Modularity does not (T79); the rules box fails on Error handling / Input validation (T76).

## Review (worker 12, 2026-12-05) — partial
- No model was run and nothing was downloaded (user instruction mid-review: model tests go to the Vagon GPU machine). A FLUX.2 Klein download started by mistake was cancelled at 5 %; the app's cancel removed its partial file. No model file was deleted.
- Real app (built out/ of 896bff2e, own profile and port, models folder of hard links to the existing MOSS and SD 1.5 files): AI Models > Image at 1440x900 and 960x600 — MOSS row "CPU offload", Ready; with the tokenizer moved aside, "Needs 1 file · Download files" and "Missing tokenizer: tokenizer_qwen3.5.json · Get" are clear; empty folder shows "No models installed yet" with what to do. Image Studio with MOSS selected: Advanced shows MOSS's schema (CFG hint "tuned for 3.0", steps 50), no overflow at either size. Reference mode refuses local models in the provider; Edit mode offers MOSS (T82).
- Refused state: read in code (`applyHardFloor` → `fitBadgeView`): only "Too big" with the reason in a hover tooltip, Download still live (T81). Not opened in the app: this laptop meets the floors and there is no hardware override.
- Upgrade checks without models: @modelcontextprotocol/sdk 1.32.2 deduped and inside the agent SDK's peer range; an in-process `createSdkMcpServer` tool listed, called and rejected a bad argument over the MCP client. @sentry/electron 7.16.0 on Electron 42.11.18: `init` before ready and an event delivered to a local endpoint. App start log on Electron 42: no errors.
- Findings: T81 low-medium, T82 low. Pre-existing, not this milestone's code (not filed): `modelsSetFolder` accepts a file or a missing path (and a non-string silently resets to the default) and the screen then shows the empty state instead of an error.

## Not yet reviewed
- A packaged build (electron-builder 26.18 + Electron 42): not built (long build; electron-builder may fetch tools, and downloads were stopped).

## Not yet reviewed — needs the Vagon GPU machine
- MOSS-Image live probes: a companion deleted after download, a truncated model/tokenizer file in the app, a prompt of several thousand characters through the Qwen3.5 encoder, a non-square size, cancel mid-generation, a second model generating right after.
- One SD 1.5 image and one FLUX.2 Klein image after the upgrades (Electron 42, sharp 0.35 override).
- Generate with a companion missing (preflight refusal message on screen) and the "can't run on this computer" refusal at Generate on a card under 6 GB.
- Edit mode with MOSS selected and a source image (the refusal runs after the Content Safety image classifier).
- Model-running upgrade regressions: library search embeddings (transformers + sharp 0.35 in the app), local LLM (node-llama-cpp) and sherpa-onnx STT/TTS on Electron 42.
