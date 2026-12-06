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

## Review (worker 15, 2026-12-06) — partial, on the Vagon GPU machine
- Built release-1.5.3 (117f7ab4) on the VM: `npm ci` + `npm run build` OK; `electron-builder --win --dir` FAILS in afterPack (T83). Ran the unpackaged app (own profile, as the standard user, CDP over the SSH tunnel) and the `win-unpacked` folder the builder wrote before failing. sd-cli installed by the app (CUDA 12, 81 s). Models folder = hard links to the VM's MOSS files plus SD 1.5 Base Q4 and FLUX.2 Klein 4B Q4 downloaded by the app (Klein's Qwen3-4B encoder fetched by hand: link-only by design).
- Holds: non-square MOSS 1344x768 (correct picture, 85 s at 12 steps); cancel mid-generation (plain "Image generation cancelled", sd-cli gone, GPU back to idle, no temp file left); a second model right after (SD 1.5 512² in 14.5 s, then FLUX.2 Klein 1024² in 37 s, both correct); Edit with MOSS + source image refused in 132 ms with a plain message, logged at warn; tokenizer moved away → Image Studio shows "needs tokenizer_qwen3.5.json … Place it next to the model file … Get it: <link>"; `VIDTSX_FAKE_HARDWARE=4,16` → card "can't run" and Generate refused on screen ("needs a graphics card with at least 6 GB … yours has 4 GB"), logged; `12,8` → MOSS not refused (T77 waiver), plan = `--vae-tiling`. Packaged (`win-unpacked`): SD 1.5 and MOSS generate, content-safety classifier runs on outputs, multilingual-e5-small downloads, loads and embeds (transformers + onnxruntime + sharp 0.35 on Electron 42).
- RAM on the T4 with the app's 12 GB plan: sd-cli peak working set 1,029 MB, peak private commit 9,597 MB, system free memory dropped by at most 1.06 GB, GPU 8,661 MiB, 366 s (docs/release-1.6/moss-image-measurements.md).
- Findings: T83 high (packaged build fails), T84 medium (truncated model/tokenizer: "Ready", then "sd-cli exit code 1. See details" with no details, nothing in the log), T85 low (8,000-character prompt: ~28 s per step vs ~5.5). Rules: Error handling and Structured logs ("logged with detail") fail for T84; Input validation holds for the prompt cap (T76) on the GPU too.
- Screens were seen at the VM window's 1184x761 only (not 1440x900 / smallest).
- Not filed (outside this milestone): Klein's "Download files" answers success while downloading nothing (encoder is link-only, X70); the version still reads 1.5.2 (bump belongs to the release step); test files left on the VM in `C:/vidtsx/r15/trunc` (truncated copies) and the VM worktree `C:/vidtsx/r153`.

## Review (worker 16, 2026-12-06) — partial, on the Vagon GPU machine
- Same VM build as worker 15 (release-1.5.3 @117f7ab4, unpackaged, own profile C:/vidtsx/r15, as the standard user, CDP over the SSH tunnel). The LLM and voice-engine screens are env-gated off in this build (VITE_FF_AI_LLM / VITE_FF_AI_AUDIO_ENGINE / VITE_FF_TOOLS), so they were driven through the same IPC calls those screens make; library search through the real Assets screen. Downloads on the VM only: SmolLM2 360M Q8 (386 MB, 5 s), Whisper Tiny EN and VITS LJSpeech (sherpa). No model file deleted; truncated test copies kept in C:/vidtsx/r16/trunc, the real e5 model restored (118,308,185 bytes) and re-verified.
- **Local LLM (node-llama-cpp on Electron 42) holds:** GPU found (Vulkan, Tesla T4); load 2.3 s; chat "capital of France" → "Paris"; generate 111 tokens at 35 tok/s warm; works alongside sherpa and the e5 worker. Failure cases: missing file, truncated GGUF, unknown id each refused without a crash, but unlogged and with raw text (T88).
- **sherpa-onnx STT/TTS holds for normal input:** STT on the model's test WAVs matches the reference text (1.7 s for ~17 s of speech); TTS 4.8 s clip in 2.7 s, transcribed back correctly; m4a input converted. Failures: empty text or Arabic text to the English voice crashes the whole app (T86); a 590 s file keeps only ~30 s of text (T87); not-downloaded model → "Please check your config!", nothing logged (T88).
- **Library search vector build in the app holds:** Assets › Refresh indexed 51 seeded files, vectors 51/51 in ~2 s, meaning queries hit (owl-hoot and page-flip at rank 1, glass-crack rank 4, shutter rank 5) with the Smart marker; a new file added after sherpa was loaded in the main process got its vector (52/52) and was found first — the onnxruntime DLL split still works on Electron 42. Failure case: truncated e5 model → search falls back to words (Basic), but the tooltip shows raw engine text and the status says "building 0 / 0" forever (T89).
- Screens: Assets (search results) at 1440x900 and 960x600 — no overflow, readable, Smart marker visible. Not looked at: the hidden LLM/voice screens.
- Rules: Error handling fails (T86, T88, T89); Input validation fails for TTS text (T86); Structured logs: library search logs failures at warn with detail, local LLM and voice engine log none (T88).

## Not yet reviewed
- A packaged installer: blocked by T83 (only the `win-unpacked` folder was smoke-tested).

## Not yet reviewed — needs the Vagon GPU machine
- Re-checks for T83 (installer) and T84 once fixed (and T86/T87 once fixed).
