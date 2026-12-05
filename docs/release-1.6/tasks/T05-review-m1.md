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

## Not yet reviewed
- Live MOSS-Image probes on the dev laptop's GPU (no MOSS, SD 1.5 or FLUX.2 Klein files are on disk; needs ~9.4 GB + small downloads): a companion deleted after download, a truncated model/tokenizer file in the app, a prompt of several thousand characters through the Qwen3.5 encoder, a non-square size, cancel mid-generation, a second model generating right after.
- One SD 1.5 image and one FLUX.2 Klein image after the upgrades (Electron 42, sharp 0.35 override).
- Screens: Image Studio with a MOSS model selected (params, no img2img/reference), the missing-files and refused ("can't run on this computer") states in the real app; empty/loading/error states of the catalogue.
- Upgrade regressions outside the smoke test not yet exercised: library search embeddings (transformers + sharp 0.35 in the app), local LLM (node-llama-cpp) and sherpa-onnx STT/TTS on Electron 42, Sentry init, agents' MCP SDK 1.32.2, a packaged build (electron-builder 26.18 + Electron 42).
