# V2 line (2.0 → 3.0) — local models expansion and studio upgrades

> **Status: plan agreed with Hasan on 2026-11-17. The 2.0 part is built on branch `release-2.0`
> (the release-2.0 run, 2026-11-17 to 2026-11-18): not merged, nothing of it run on a GPU.
> Nothing else is built.**
>
> **Status of the 2.0 work packages after the release-2.0 run (2026-11-18).** "needs GPU" = the
> code and its unit tests are in, the GPU re-test is Hasan's.
>
> | Package | State | Commits on `release-2.0` |
> |---|---|---|
> | E1 | done, needs GPU: the app installs `master-1106-532d2c1`, CUDA 12 on NVIDIA, Vulkan otherwise, Vulkan fallback when the CUDA build lists no GPU device | `9f371d2d`, `ebd8c3c6`, `de0dbb2d`; UI `fb704fed`, `75772948`; `877aa8ad` (no install while a generation runs) |
> | E2, E3 | done, needs GPU: temporal tiling with every tiled video decode; `--max-vram -1` after `--offload-to-cpu`; the text encoder was already on the CPU at 8 / 6 GB (no change); whole-run fit badge on installed image rows and catalogue cards (the three FLUX.2 klein cards stay ungraded) | `e6b78a88`, `25b6b7ad`; UI `fb704fed`; `ec85f9b5` (both image answers name the memory moves) |
> | E4 | done, needs GPU: the `lora` companion kind, `loras\<family>\`, one `--lora-model-dir` + `<lora:name:strength>` tags | `ea3473b4`, `3dc8a368` |
> | E5 | **decided against in this run: a decode-only retry is not possible on this engine.** The ladder from `gpu-e2e-fixes` stays as it is (it re-samples); no workaround built | — (finding in `e6b78a88`) |
> | C2 (existing models) | done, needs GPU: the five Wan models carry their few-step LoRA + 4 steps / guidance 1 (3 / 1 on the 5B); companions-only download for an installed model; `recommended` only on `wan21-t2v-1.3b-q4`; LTX-2.3 Dev + LingBot demoted; minimums unchanged; the 5B defaults to 832×480 with `480p` / `720p` as a choice; the switch `'local-video-experimental'` ships on | `8546f999`, `7c70b0c8`, `fcb1cd12`, `5fa64a6e`, `d99a7c71`, `330c42c8`; UI `fda4428b`, `26e2016b`, `3eef12f6`, `cb01b1e0` |
> | L1 | done: one shared licence type + rules, all 121 entries of the eight catalogues carry a licence, acceptance storage, main's guard on the image, video, local LLM and audio downloads | `0fd06238`, `05e6d710`, `1bd1553a`, `dfc7d3b0`, `05c77f51`, `df732e19`, `57827c7a`, `e9a2dc45`, `8e519441`, `a04514ce`, `5e5133c1`, `60f0aae1`; `6a196c88` (the guard on "download missing files") |
> | L2 | done, needs Hasan's pass with real downloads: the licence line, the one-click confirm, the dialog, the gate in front of every model download (no accepting button was pressed, no download started) | `ef123157`, `e8c5f9ea`, `e64f7df1`, `5ff287c1`, `7eb0ae7d`, `633aa8f9`, `34864710`, `98c88b3e`, `08ffb00c`, `13f97b5b`, `92302ab2` |
> | R2 (minimal form) | done, needs GPU: an RTX 50 card wants `cu130`; with no catalogue entry it gets the CPU runtime + the message; the install self-test runs one small operation on the GPU (never run). **The CUDA 13.0 runtime zip: not built; the build + publish steps are written for Hasan** (the run's handoff `35-A6-b.md` §6) | `a9e2822c`, `6ce182dc`, `b304e746`, `e136c9d3` |
>
> **Release decision (2026-11-17, end of session):** 2.0 ships with three things only — the
> runtime fix, model licensing and the local video fix. Everything else in this plan is
> spread over 2.1 to 3.0 (section 0). The work packages below are unchanged; only their
> release moved.
>
> This plan merges seven research reports (saved verbatim in `research/`) with the decisions
> Hasan took in the planning session. Read the matching report before starting any work
> package: the reports hold the exact repos, file names, byte sizes, flags and source links.
>
> **Numbers.** Nothing in the reports was run on hardware. Every time, VRAM and size figure is
> a model-card, vendor or community number unless a report says "measured". Section 8 lists
> the tests that turn them into facts.
>
> **Branches.** The session ran on `end-to-end-p0`, which was 342 commits behind `main`; the
> catalogue, runtime and studio-page files are almost identical on both. **An unmerged branch,
> `gpu-e2e-fixes` (26 commits on top of `main`, a clean fast-forward), already holds part of
> the 2.0 engine work** — see "Start here". The research agents read `main` and did not see
> it. These docs are untracked files in the main checkout; nothing here has been committed.

## Start here — the 2.0 build session

Read this section, then section 0, then the work packages it names. Open a research report only for the package in hand.

**1. Base branch.** Build on `gpu-e2e-fixes`, not on bare `main`.

- It is the bug-fix run from the GPU test (2026-11-11 and 12): 26 commits, `main` (`ee1f39af`) is its ancestor and has not moved. Its log is `.vidtsx-temp/bugfix/FIXLOG.md`.
- Merging it into `main` needs Hasan's go, open since 2026-11-12 (section 9 item 8). Either he fast-forwards `main` first, or the 2.0 branch is cut from `gpu-e2e-fixes`.
- Work in a new worktree (the pattern under `.vidtsx-temp/`). The main checkout holds Hasan's uncommitted timeline and splash work on `end-to-end-p0`; do not touch it.
- These docs are untracked in the main checkout. Read them there by absolute path (`d:\repos\VidTSX-STUDIO\docs\v2-models\`) or copy the folder into the worktree. Commit only when Hasan says so.

**2. What `gpu-e2e-fixes` already contains.** Built and unit-tested; its GPU re-test is still owed (FIXLOG, "Vagon / live re-test list").

| Plan item | Already there | Still to do |
|---|---|---|
| E2 (memory and decode) | Video: a memory estimate per Wan family and a planned `--vae-tiling` (`video-memory-estimate.ts`, `offload-plan.ts`). Images: an offload planner that counts encoders and VAE (the Flux out-of-memory bug, `53fe268d`), and `--vae-tiling` for SDXL 1024² | Temporal tiling and `--max-vram`, which need the engine update; re-check the planner's constants on the new engine |
| E3 (fit check) | Raised Wan VRAM and RAM minimums; a RAM-aware "Low RAM" badge | The image fit badge still counts only the main file (FIXLOG, X-I1a) |
| E5 (retry) | A retry ladder with visible retries and no silent CPU decode (`local-video-retry.ts`) | Retries still re-sample, because the pinned engine cannot keep the sampled result. Re-check after E1 |
| A1 (transcripts drop words and speakers) | Fixed (`4f285fb5`) | Nothing |

Fully open on that branch: E1 (the engine is still `master-778`, Vulkan build only), E4 (the image runner still sends `--lora-multiplier`), few-step video defaults (still 20 steps), and all of tracks L and R.

**3. Order for 2.0.**

1. E1, then the image regression on this machine (H3).
2. E4, then the rest of E2, E3 and E5 on the new engine.
3. C2 for the existing Wan models. Run the video gate (H1) on this machine first, then on the GPU VM together with H2 and the FIXLOG re-test list.
4. L1 (licence type and catalogue data). It has no UI.
5. R2 in its minimal form.
6. L2 (model cards and the dialog) last. It touches `src/features/ai-models/`, which the unmerged `prism-restyle` branch also changes. Ask Hasan whether L2 goes on top of Prism or before it (section 9 item 9).

**4. Gates for every change.** `npm run check:types` (baseline-checked; the bug-fix run ended at web 25 / node 8) and `npx vitest run` (the full run flakes under load, so re-run a failing file alone before believing it). Exact version pins only.

**5. What needs Hasan.** The merge go for `gpu-e2e-fixes`; a GPU VM session for H1 and H2; an RTX 50 machine for H5 once R2 is built; the Prism question for L2.

## 0. Release map

| Release | Headline | Work packages | Why here |
|---|---|---|---|
| **2.0** | Runtime fix + model licensing + local video fix | R2 in its minimal form (below), L1, L2, E1–E5, the existing-model part of C2 | The three things that are wrong in what already ships |
| 2.1 | Models | C1, E6, the new video models of C2, C3 | New image models and local editing, new video models; no page work, so nothing blocks it |
| 2.2 | Audio Studio | Track A | Five tabs on the speech-engine update. Its Engine control and history list are written as shared parts so 2.3 reuses them |
| 2.3 | Video Studio | Track S, track V | The rest of the shared studio parts are built here |
| 2.4 | 3D | D1, D2, D4, track M | TRELLIS.2, the workbench, the turntable render, import, cloud 3D |
| 2.5 | Enhance tools | R1, R3–R8, T1–T8, D3 | The restructured Python runtime and its first wave of tools |
| 3.0 | Second wave | Section 3.2 | Avatars, local music, voice changer, dubbing, splats, rigging |

Hasan decided the 2.0 row. The order of 2.1 to 2.5 is a proposal he has not confirmed.

### 2.0 in detail

**Runtime fix** — the minimal fix, confirmed by Hasan (decision 19):

- Add a CUDA 13.0 build of the current stack from the same lock (PyTorch 2.14's default wheel is already CUDA 13.0).
- `chooseVariant()` picks by GPU generation: RTX 50 cards get the new build. Every other card keeps the build it has today, so nothing that works now changes.
- The install self-test runs a real CUDA operation, so a mismatch fails at install and not at first use.
- Test H5 on an RTX 50 card comes after the fix is built (Hasan's call). Until it passes, describe the fix as built, not verified on the card. A rented machine is enough, even a Linux one, for the PyTorch-level check.
- Not in 2.0: the base + packs split, family runners, persistent worker, GPU arbiter (all 2.5).

**Model licensing:**

- L1 and L2 as written in track L, with the one-click "I understand" for conditional licences (decision 17).
- Applied to today's catalogue: the five non-commercial image entries go behind the dialog; `flux2-klein-9b-q4` loses `recommended`; SD 3.5 and LTX-2.3 get the "conditions" level (revenue caps — re-read both licences when writing their notes).
- Check before release: report 05 says the speech-engine build we ship (1.12.35) contains espeak-ng, which is GPL-3. This is unverified, and it is a question about our own bundle, not about a model. Confirm it, then decide whether it can wait for the 2.2 update.

**Local video fix** (decision 20) — make the video models we already list finish in a reasonable time:

- **E1:** update the engine and ship the CUDA build to NVIDIA cards. The engine is shared with images, so the image regression test (H3) is part of 2.0.
- **E2, E3:** decode in tiles, the offload defaults, and a fit check that counts companion files and decode memory. Part of this already exists on `gpu-e2e-fixes`, including a fix for the Flux out-of-memory bug that still needs its GPU re-test (H2); see "Start here".
- **E4:** LoRA support, which the few-step add-ons need.
- **E5:** the retry ladder. It exists on `gpu-e2e-fixes` but re-samples on every retry; make it decode-only if the updated engine allows it.
- **C2, existing models only:** few-step LoRA add-ons for the three Wan sizes already in the catalogue (1.3B, 5B, 14B); few-step defaults (CFG 1, 49–81 frames); corrected `minVramGB` / `minRamGB`; `recommended` only on entries that produced a clip in test H1; LTX-2.3 Dev demoted.
- **Not in 2.0** (*proposed*, section 9 item 1): new video models (Wan 2.2 A14B, VACE 1.3B, the FastWan GGUF) and FLUX 3 Max wait for 2.1.
- **Gate (test H1):** a 5-second 480p clip in about 5–8 minutes on a 6–8 GB card. If the gate passes, local video ships as fixed. If it does not, 2.0 ships the improvement that was measured, with local video labelled "experimental". The fallback (Wan on the Python runtime) needs the 2.5 restructure and does not fit 2.0.

## 1. What the whole plan delivers (2.0 → 3.0)

| Area | What the user gets |
|---|---|
| Images | New low-VRAM models (Z-Image-Turbo first), local instruction editing, licence info on every model |
| Video (local) | Clips that finish: 480p, 3–5 seconds, 3–4 sampling steps, on 6 GB cards and up |
| Video Studio | A shot workbench: saved recipes, variations, continue a clip, prompt help, one gallery shared with the asset library, send to the Studio timeline |
| 3D | Textured models (TRELLIS.2), photo-to-relief, sharper geometry (TripoSG), import of existing models, cloud 3D models |
| 3D Studio | A workbench with real lighting, and a one-click turntable or camera-move clip for the timeline |
| Audio Studio | The Transcribe page becomes five tabs: Transcribe, Speak, Voices (cloning), Clean up, Sound |
| Enhance tools | Background removal on video, upscale, face fix, slow motion, click-to-mask, object erase, depth, auto-tagging — each as an action where the user already is |

## 2. Decisions

Taken by Hasan on 2026-11-17 unless marked *proposed*.

| # | Topic | Decision |
|---|---|---|
| 1 | Video Studio store | **One store.** Clips save into the asset library; the Video Studio gallery is a view over it. |
| 2 | 3D Studio store | Generated models save to the asset library automatically. |
| 3 | Merge order | Page work lands after the Prism restyle is on `main`. |
| 4 | Python runtime | Go with the full recommendation (base + packs, family runners, persistent worker, GPU arbiter, RTX 50 build) and the whole first wave of tools. |
| 5 | Weights on unreliable hosts | If the original host is not dependable (Google Drive), we may mirror the weights on Cloudflare R2. Permissive licences only. |
| 6 | Gated models | Plan around ungated models (SAM 2.1, not SAM 3). No Hugging Face login step for now. |
| 7 | AMD and Intel GPUs | ONNX models through DirectML, later (section 3.2). |
| 8 | Licence info | **Every catalogue model carries licence info.** Models with conditions (revenue cap, territory, notice) may stay "recommended", with a note. |
| 9 | Non-commercial image models | Keep them, behind the licence dialog. |
| 10 | FLUX.3 Klein | Add it and keep it recommended, with a note about the $5M revenue cap. |
| 11 | Image/video engine update | Yes. |
| 12 | TRELLIS.2 licence notice | Accepted under rule 8 (Meta's DINOv3 notice). |
| 13 | Audio Studio first cut | Five tabs: Transcribe, Speak, Voices, Clean up, Sound (cloud). Voice changer and dubbing wait. |
| 14 | 3D Studio | The turntable render and import of existing models are in the first 3D release. Transparent background is the default for rendered clips. Cloud 3D models wanted. |
| 15 | Rigging, video-to-splat, texturing an existing mesh | Skipped for now; later versions. |
| 16 | Likeness policy | Approved as written in section 5.2. |
| 17 | Acknowledge step for conditional licences | Yes: a one-click "I understand" on first download (section 5.1). |
| 18 | Release split | **2.0 = the runtime fix, model licensing and the local video fix (decision 20).** Everything else is spread over 2.1 to 3.0 (section 0). |
| 19 | Runtime fix in 2.0 | The minimal fix (RTX 50 build, variant choice by GPU generation, a real self-test). The restructure waits for 2.5. The RTX 50 test runs after the fix is built. |
| 20 | Local video | Fixed in 2.0: E1–E5 and the existing-model part of C2 (section 0). |

## 3. Scope

### 3.1 In releases 2.0 to 2.5, by track

| Track | Contents |
|---|---|
| Engines | Image/video engine update, CUDA build, memory and decode defaults, LoRA fix, fit check |
| Licences | Licence info on every model, the dialog |
| Catalogues | Image additions and clean-up; video few-step line-up; FLUX 3 Max as a cloud video model (*proposed*) |
| Python runtime | Base + packs, three GPU variants, family runners, persistent worker, GPU arbiter, the eight first-wave tools |
| Audio | whisper.cpp update, transcript save fix, speech-engine update, Audio Studio with five tabs, voice library with consent |
| 3D models | TRELLIS.2 (binary), MoGe-2 relief, TripoSG, reduce-faces |
| 3D Studio | Model-agnostic page, orientation fix, offline lighting, workbench, turntable render, snapshot hand-off, gallery parity, import, cloud 3D |
| Video Studio | The nine must-haves of report 06 (*the list itself is proposed* — Hasan confirmed the three policy questions, not the list) |

### 3.2 3.0 and after

- **Avatars:** lip-sync (MuseTalk 1.5), portrait animation (LivePortrait).
- **Audio:** local music (ACE-Step 1.5), local sound effects (MOSS-SoundEffect), voice changer, dubbing, Qwen3-TTS and VoxCPM2, Arabic cloning unless pulled forward (section 9, item 4).
- **3D:** Gaussian splats and a splat viewer, Hunyuan3D shape, PartCrafter, Hi3DGen, rigging, texturing an existing mesh, video-to-splat. The last three need our own compile pipeline for GPU extensions.
- **Video:** Kandinsky 6 Lite (audio + lip-sync, Python only), storyboard and multi-shot helper, sound on a clip, video-to-video editing.
- **Enhance:** SeedVR2 quality upscaler, video object removal, pose capture, relighting.
- **Runtime:** Python 3.12 line with newer PyTorch, DirectML for AMD and Intel, a Mac variant.

### 3.3 Excluded

Each report has an "Excluded" table with reasons (non-commercial weights, GPL code, gated downloads, too much VRAM). Do not re-evaluate those without new facts.

## 4. How the engines fit together

| Lane | Today | After this plan |
|---|---|---|
| Image/video binary (`sd-cli`) | `master-778` (2026-07-14), Vulkan build only | `master-1106` or later, CUDA build for NVIDIA and Vulkan for everything else |
| Transcription binary (whisper.cpp) | v1.8.3 | v1.9.5 |
| Speech engine (`sherpa-onnx-node`) | 1.12.35, CPU | 2.0.1, CPU; a breaking update |
| 3D binary (`trellis.cpp`) | not present | new lane, v0.8.1 or later |
| Python runtime | one 2.8 GB stack, two variants, two models | base + small packs, three variants, family runners |
| Cloud | fal and BytePlus video, ElevenLabs sound | plus FLUX 3 Max video and 3D endpoints through fal |

Shared pieces to build once (they live in `src/shared/` or main services, per the feature-isolation rule):

- **Licence info type and dialog**, used by every catalogue.
- **GPU arbiter:** one main-process service that hands the GPU to one engine at a time.
- **Enhance action registry:** each tool registered once becomes a clip or image action, an agent tool and a Flows node.
- **Studio parts:** model picker cards, recipe store, persistent job list, gallery over the asset library, hand-off events between screens, the Engine control (Auto / On this computer / Cloud).

## 5. Policies

### 5.1 Licence info (decision 8)

Three levels, one field on every catalogue entry (image, video, audio, Python tools, 3D, local LLM):

| Level | Examples | Card shows | On first download |
|---|---|---|---|
| Permissive | MIT, Apache-2.0, BSD | Licence name and link | Nothing |
| Conditions | FLUX.3 Klein ($5M cap), TRELLIS.2 (DINOv3 notice), Tencent (territory), Stability ($1M cap) | Licence name, link, one-line note; may be "recommended" | One click "I understand", stored in settings (decision 17) |
| Non-commercial | FLUX.2 Klein 9B, Flux.1 Dev / Fill / Mini, SDXL Turbo | "Not for commercial use" badge; never "recommended" | The dialog with the terms and an explicit accept |

Consequence today: `flux2-klein-9b-q4` loses its `recommended` flag.

### 5.2 Likeness policy (approved, decision 16)

Covers voice cloning first (release 2.2), then lip-sync, voice changer and portrait animation.

1. **Allowed:** yourself, or someone who gave permission. First use of a voice or face asks "This is me" or "I have this person's permission"; the answer is stored with that voice or face (who, date, sample hash).
2. **Not built:** face swap, celebrity or public-figure presets, clone from a URL, a voice marketplace.
3. **Marked:** a watermark (Perth, MIT) and an "AI-generated" tag on every cloned-voice file; an export reminder about YouTube's altered-content label when a project has AI voice lanes.
4. **No friction for ordinary references:** product photos, characters and start frames need no consent step.
5. **Local by default:** a sample leaves the machine only when a cloud engine is chosen, with a notice.

The app is open source and local, so this sets defaults and provenance; it cannot stop a determined misuser.

### 5.3 Rules that still hold

- Users never run pip and never compile. No compile pipeline of our own before 3.0 (decision 15).
- Weights come from the original host, except under decision 5.
- A generation must work offline once its files are downloaded.
- Exact version pins. Fix on the way: `@remotion/three` and `@remotion/compositor-win32-x64-msvc` use `^` in `package.json`; `sherpa-onnx-node`, `sherpa-onnx-win-x64` and `node-llama-cpp` do too.

## 6. Work packages

Sizes: S ≈ a day, M ≈ two to four days, L ≈ a week or more. Sizes come from the reports where they gave one; "(mine)" marks my own estimate.

### Track E — Engines (release 2.0: E1–E5; release 2.1: E6)

Read: `research/02-image-models.md` §3, `research/03-video-models.md` §1 and §4.

| ID | Work | Size | Done when |
|---|---|---|---|
| E1 | Update `sd-cli` to `master-1106-532d2c1` or later. Ship two builds: CUDA 12 (+ its runtime zip) for NVIDIA, Vulkan for the rest. Files: `src/main/services/sdcli-install.ts`. | M | Both builds install by GPU vendor; SD 1.5, SDXL, Klein 4B and Wan 1.3B still generate on the 4 GB laptop; progress parsing still works |
| E2 | Memory and decode defaults: `--offload-to-cpu --max-vram -1` for families with large text encoders; `--vae-tiling --temporal-tiling` for video; text encoder on CPU at 8 GB or less. | S–M | Flux.1 Dev Q8 completes on a 16 GB card; a Wan clip decodes without a 20 GB spike |
| E3 | Fit check counts companion files (text encoder, VAE) and decode memory. Files: `src/shared/model-library/fit.ts`, `sdimage-preflight.ts`, `sdvideo-preflight.ts`. | S | The fit badge for Flux.1 Dev on 16 GB says "offload", not "ok" |
| E4 | LoRA support. Remove `--lora-multiplier`; pass a directory to `--lora-model-dir`; put strength in the prompt as `<lora:name:0.8>`; add a `lora` companion kind and a `loras/` folder per family. Files: `src/local-image-engine/sd-cli-runner.ts`, `src/local-video-engine/video-cli-runner.ts`. | S–M | An image LoRA and a video few-step LoRA both load on quantized files |
| E5 | Video retry ladder: after a decode failure, retry the decode only (smaller tiles, then the tiny decoder); never sample again. Write MKV and remux with our ffmpeg when a model has audio. | S–M | A forced decode failure recovers without re-sampling |
| E6 | Reference-image flag `-r` (repeatable), plus `--llm_vision`, `--tokenizer`, `--model-args`, `--flow-shift` for the new families. | S | Klein 4B edits an image from an instruction on the 4 GB laptop |

**Gate after E1–E5 (decides part of track R):** a 5-second 480p clip must finish in about 5–8 minutes on a 6–8 GB card. If it does not, Wan moves to the Python runtime for NVIDIA users (`research/03` §4, diffusers 0.43 runner). That move cannot happen before 2.5; section 0 says what 2.0 does if the gate fails.

### Track L — Licences (release 2.0)

| ID | Work | Size | Done when |
|---|---|---|---|
| L1 | One shared licence type (name, URL, level, note) in `src/shared/`; add the field to every catalogue. `python-models/registry.ts` already has `licence: { name, url }` — extend it, do not fork it. | S–M (mine) | Type check fails for a catalogue entry without licence info |
| L2 | Model cards show the licence line and note; the dialog for the non-commercial level; the one-click acknowledge step (decision 17); acceptance stored in settings. | M (mine) | Downloading a non-commercial model is impossible without accepting |

### Track C — Catalogues (release 2.0: the existing-model part of C2; release 2.1: the rest)

**C1 Images.** Read `research/02` §1 and §2 for exact repos, files and bytes.

| When | Add | Notes |
|---|---|---|
| On the current engine | Z-Image-Turbo (Q3_K, Q4_0, Q6_K, Q8_0) | The default for 6–12 GB. Reuses the Qwen3-4B encoder and the FLUX.1 VAE already known to the catalogue |
| | Z-Image base, ERNIE-Image-Turbo, Chroma1-HD | ERNIE needs the FLUX.2 VAE and a Ministral encoder |
| | Klein 4B editing | Set `reference: true`; needs E6 |
| | Klein companions | Add download URLs for the FLUX.2 VAE (ungated Comfy-Org copy) and the Qwen encoders — Klein is not one-click today |
| | Qwen-Image-Edit-2511 + Lightning LoRA | 16 GB and up; needs E4 |
| After E1 | FLUX.3 Klein (recommended, with its note) | Needs L1 |
| | Mage-Flow Turbo and Edit Turbo, Iris-3B Turbo, MOSS-Image SFT | Measure first (section 8) |

Clean-up: drop `recommended` from Klein 9B, BK-SDM-Tiny and SD 1.5 base; demote SD 3.5; remove the Flux.1 Schnell Q2_K / Q3_K entries and the 23.8 GB full file; move the five non-commercial entries behind the dialog.

**C2 Video.** Read `research/03` §2 and §3.

| Tier | Default | Needs |
|---|---|---|
| 6 GB or less | Wan 2.1 T2V 1.3B Q4 + a 4-step LoRA (rCM or Self-Forcing) + tiny decoder | E1, E2, E4 |
| 8 GB | FastWan 2.2 TI2V 5B, 3 steps | E1, E2 |
| 12 GB | Wan 2.1 14B Q4 + LightX2V 4-step LoRAs | E4 |
| 16–24 GB | Wan 2.2 A14B I2V and T2V + LightX2V | Two-file profiles (`--high-noise-diffusion-model`) |

Also: Wan 2.1 VACE 1.3B (reference image on 6 GB). Clean-up: take `recommended` off entries that never produced a clip on real hardware; demote LTX-2.3 Dev and LingBot; correct `minVramGB` / `minRamGB`; defaults become few-step, CFG 1, 49–81 frames. Do **not** add Wan 2.2 TI2V 5B Turbo (non-commercial source licence).

**C3 Cloud video (*proposed*).** FLUX 3 Max through the fal provider: a new dialect in `src/video-engine/`. Text and image to video, first and last frame, 5–20 seconds. Check the endpoint's resolution ceiling and price on fal first; sources disagree.

### Track R — Python runtime (2.0: the minimal form of R2 in section 0; release 2.5: the rest)

Read: `research/01-python-runtime.md` §1–§3.

Decide at the start of 2.5 whether the new base starts on Python 3.12 with a newer PyTorch directly. The restructure now happens months later than first planned, and doing it on 3.11 would mean rebuilding the base twice.

| ID | Work | Size | Done when |
|---|---|---|---|
| R1 | Split the stack: a **base** per GPU variant (Python 3.11.15, torch 2.14.0, torchvision, torchaudio, numpy 2.4.x, onnxruntime) and one **models pack** for all variants (spandrel, opencv-python-headless, diffusers, accelerate, gguf, sentencepiece, transformers, and TripoSG's jaxtyping, typeguard, fast-simplification). Pack is layered ahead of site-packages. Files: `scripts/ai-runtime/`, `src/main/services/ai-runtime/`. | L (mine) | A pack update downloads only the pack; the deepest path stays inside the Windows limit |
| R2 | Three variants: `cu130` (GTX 16xx, RTX 20–50), `cu126` (GTX 9xx / 10xx only), `cpu`. `chooseVariant()` picks by GPU generation. The self-test runs a real CUDA operation. Files: `ai-runtime/catalogue.ts`, `preflight.ts`, `selftest.ts`. | M (mine) | An RTX 50 card installs `cu130` and passes; a GTX 10xx installs `cu126` |
| R3 | Pack install service (reuse the runtime install path: resume, hash, atomic reveal). | M (mine) | Install, update and removal of a pack work from the AI Models page |
| R4 | Engine: `video`, `audio`, `mask` and `mesh` input kinds (image only today); a frame-streaming helper over ffmpeg pipes; a VRAM budget guard that refuses to spill into shared memory. Files: `src/main/services/python-models/registry.ts`, `src/local-python-engine/`, `resources/pipelines/common/`. | M (mine) | A 60-second clip is processed without holding it in RAM |
| R5 | Persistent worker: a stdin loop with load / run / unload and an idle timeout, behind the same `runPythonModel` call. | M (mine) | Second call to the same model starts in under a second |
| R6 | GPU arbiter across `sd-cli`, the local LLM, whisper and Python. | M (mine) | Starting an image job while a Python model is loaded unloads it first, with no out-of-memory error |
| R7 | Three family runners: spandrel (upscalers, restorers, erase), transformers-vision (masks, depth, captions), ONNX. A model in a covered family is a catalogue entry, not new code. | M–L (mine) | Adding a second upscaler needs no Python change |
| R8 | R2 mirror for permissive weights with an unreliable upstream (decision 5); record source, licence and hash per mirrored file. | S | RIFE installs with one click |

**First-wave tools** (each registered once in the Enhance action registry):

| ID | Tool | Model | Where it appears | Needs |
|---|---|---|---|---|
| T1 | Remove background on video | BiRefNet (MIT) | Clip action in the Studio timeline and Video Studio; Image Studio's action gets the better model | R4 |
| T2 | Upscale | Stills: the image engine's built-in Real-ESRGAN mode. Clips: Real-ESRGAN through the spandrel runner | Image Studio, Video Studio, timeline | R4, R7 |
| T3 | Fix faces | GFPGAN v1.4 (Apache-2.0) with a permissive face detector | An option inside Upscale | R7 |
| T4 | Smooth slow motion / 60 fps | RIFE 4.25 or 4.26 (MIT) | A toggle on a slowed timeline clip; "Make 60 fps" in Video Studio | R4, R8 |
| T5 | Erase object (stills) | LaMa (Apache-2.0) | An "Erase" brush in Image Studio | R7 |
| T6 | Auto-tag, caption, read text | Florence-2 (MIT) | No button: runs on asset import (opt-in), feeds library search, gives agents a "describe this" tool | R7 |
| T7 | Depth | MoGe-2 through the ONNX runner for stills; Depth Anything 3 Small for clips | "Photo → relief" in 3D Studio; "3D motion" in Image Studio | R7 |
| T8 | Click-to-mask and tracking | SAM 2.1 tiny / small, EdgeTAM (Apache-2.0, ungated) | "Select object" on a timeline clip (feeds the masks track); click-to-cut-out in Image Studio | R5, R6 |

T2 note: after E1, also measure `sd-cli`'s own video upscalers as a possible quality tier.
T7 note: no planned feature needs depth on video yet, so Depth Anything 3 is the lowest-priority item in this wave.

### Track A — Audio Studio (release 2.2)

Read: `research/05-audio-studio.md`.

| ID | Work | Size | Done when |
|---|---|---|---|
| A1 | Fix saved transcripts dropping words and speakers. **Already fixed on `gpu-e2e-fixes` (`4f285fb5`); nothing to do once that branch is merged.** | — | A saved transcript reloads with every word and speaker |
| A2 | whisper.cpp v1.8.3 → v1.9.5; add large-v3-turbo with VAD and `--dtw`. File: `src/main/services/whisper.ts`. | S–M | Near-zero-length words measured before and after (section 8) |
| A3 | `sherpa-onnx-node` 1.12.35 → 2.0.1, pinned exactly. Repack the Piper, Kokoro v0.19, VITS and Kitten entries (espeak-ng was removed upstream). New model types: Parakeet, Pocket TTS, Supertonic, denoiser, source separation, diarization. Files: `src/audio-engine/`. | L (1–2 weeks per the report) | Every voice in today's catalogue still speaks; no entry depends on `data_dir` |
| A4 | Audio Studio shell: tab strip, settings panel on the left, result on the right, one history list with search. Replaces `src/features/transcription/`'s screen; the feature keeps its services. | M (mine) | The old Transcribe page's functions all work inside the Transcribe tab |
| A5 | **Transcribe** tab: capability line under the engine, "Keep filler words (for auto-cut)", speakers on/off, "Send to Studio". Models: Whisper (default), Parakeet TDT v3 for European languages, diarization through sherpa. | M (mine) | A two-speaker clip comes back with speakers and word times |
| A6 | **Speak** tab: script split into paragraphs with per-paragraph regenerate, a voice grid (built-in and "My voices"), "Add to timeline". Moves the TTS that today lives only in Tools → Voice AI Tester (`VoiceAITesterScreen.tsx`). Voices: Kokoro (default), KittenTTS; Arabic: Supertonic 3, Nabra. | M (mine) | A script becomes a voice-over clip on the timeline in one action |
| A7 | **Voices** tab and voice library: a folder per voice (reference WAV, transcript, cached embeddings, `consent.json`); the three-step "New voice" sheet; the likeness policy of section 5.2. Model: Pocket TTS (English). | M–L (mine) | A cloned voice is usable in Speak; no voice exists without a consent record |
| A8 | **Clean up** tab: remove noise (strength), isolate voice, remove music, normalise loudness, A/B preview. Models: DPDFNet, UVR MDX-Net, Spleeter. Also an "Enhance audio" clip action in Studio. | M (mine) | A noisy clip is cleaned and filed as a new asset linked to the original |
| A9 | **Sound** tab on cloud: surface the existing ElevenLabs `generate_sfx` / `generate_music` tools with length, loop and variations. | S (mine) | A prompt gives a filed sound asset |
| A10 | Engine control per tab (Auto / On this computer / Cloud) with a plain status line; inline "Download voice pack" in place of a trip to AI Models. | S–M (mine) | A beginner can make a voice-over without opening AI Models |

Known limits of this cut: local cloning is English only; no permissive model yet gives Arabic word timestamps together with verbatim text; filler-word retention is unverified for every candidate.

### Track D — 3D models (release 2.4; D3 in 2.5)

Read: `research/04-3d-models.md` §1–§3.

| ID | Work | Size | Done when |
|---|---|---|---|
| D1 | `trellis.cpp` as a downloadable binary lane (CUDA, CUDA 12 and Vulkan zips) with a CLI runner; TRELLIS.2 weight sets q4 (512-only), q4 full and q8 as catalogue entries; texture, resolution and face-count options; the DINOv3 notice through L1. | M (2–3 sessions) | A photo becomes a textured GLB that loads in the viewer and in a Remotion render (the output uses WebP textures — verify both) |
| D2 | MoGe-2 relief: ONNX runner; focal and shift recovery in numpy; write a textured relief GLB. Shares the ONNX family runner (R7, T7). | S–M | A photo becomes a relief mesh on CPU |
| D3 | TripoSG: vendored runner with `diso`, BRIA RMBG-1.4 and `pymeshlab` replaced (skimage fallback, our rembg, fast-simplification). | M (1–2 sessions + a test) | Geometry-only GLB on an 8 GB card |
| D4 | Reduce faces and other mesh tools in the main process with gltf-transform + meshoptimizer, so they also work on imported models and without the Python runtime. | M | A model's triangle count can be halved from the workbench |

### Track S — Shared studio parts (release 2.3; a few arrive with 2.2)

| ID | Work | Size | Done when |
|---|---|---|---|
| S1 | Gallery over the asset library: search, filter, favourites, folders, multi-select, true aspect ratio. Decide where a recipe lives (asset metadata, or a table keyed by asset id). | M–L (mine) | Video Studio shows library clips with their recipes; existing Video Studio entries are migrated |
| S2 | Recipe store: the full request (provider, model, mode, resolution, seed, inputs, cost) saved with each result; Reuse / Vary / Retry. | M | A result can be re-run exactly |
| S3 | Persistent job list covering every surface (page, Flows, agents); survives a restart. | M | A paid cloud job started by an agent shows on the page after a restart |
| S4 | Model picker dialog: one card per model across providers, "best for" line, capability badges, price or time, licence line, tabs (Recommended, Cloud, Local, All), a rule-based Auto. | M | Used unchanged by Video Studio and 3D Studio |
| S5 | Hand-off events between screens (copy the Flows `sessionStorage` pattern in `useFlowHandoffs.ts`): Image → Video ("Animate"), 3D → Image / Video, anything → Studio timeline. | S–M | "Animate" on an image opens Video Studio with the start frame filled |
| S6 | Enhance action registry and menu (tracks R and A register into it). | M (mine) | One registration gives a clip action, an agent tool and a Flows node |

### Track V — Video Studio (release 2.3)

Read: `research/06-video-studio-page.md` §3–§5. Builds on track S.

| # | Feature | Size |
|---|---|---|
| V1 | Full recipe with Reuse / Vary / Retry (S2) | M |
| V2 | One store (S1), Send to Studio timeline | M |
| V3 | Continue from the last frame; "use this frame as start" (`media/video-edit.ts`) | S–M |
| V4 | Start-frame hand-off with Image Studio (S5) | S |
| V5 | Model picker (S4); modes named by intent: Text to video, Animate an image, Start + end frame, Characters & references, Continue a clip | M |
| V6 | Enhance prompt, camera chips, style chips, reference chips | M |
| V7 | Variations 1–4, seed, Draft / Final switch, a full cost line, a spend confirmation above a set amount | S |
| V8 | Persistent job list (S3) | M |
| V9 | Gallery basics (S1); fix the forced 16:9 crop in `VideoCard.tsx`; show dollars, not legacy credits | S–M |

Also: split `VideoControlPanel.tsx` (324 lines, over the 300-line rule) while rebuilding the composer. No second timeline: several selected clips offer "Send to Studio as a sequence" or "Join into one clip" (`join-clips.ts`, on `main`).

### Track M — 3D Studio (release 2.4)

Read: `research/07-3d-studio-page.md` §3–§5. Builds on tracks S and D.

| # | Feature | Size |
|---|---|---|
| M1 | Bake orientation, centring, ground and scale into the saved GLB; remove both viewer-side rotations (`threed-studio/components/GlbViewer.tsx`, `asset-library/components/AssetDetailsPanel.tsx`) | S |
| M2 | Bundle 4–6 lighting environments so the viewer works offline (today `src/shared/components/GlbViewer.tsx` line 85 fetches one from a CDN); lighting presets, ground shadow, backgrounds, auto-rotate, clay view, stats | M |
| M3 | Model-agnostic page: no hard-coded TripoSR (`sd3d-handlers.ts`, `types.ts`), model picker (S4), options from the model's descriptor. **Required before D1–D3 can ship.** | M |
| M4 | Workbench view replacing the lightbox; look saved as `look.json` beside the model; one shared look module used by both the in-app canvas and the Remotion render | M |
| M5 | Turntable and camera-move render to the render queue: 360 spin, hero arc (default for single-photo models), push-in, rise, A→B. MP4, or transparent WebM / ProRes 4444; **transparent is the default** (decision 14). Needs a `model` control and a length control for templates, and the first three.js template verified end to end | L |
| M6 | Snapshot to the library and Image Studio; "Animate with AI" pre-fills Video Studio (S5) | S–M |
| M7 | Gallery parity through S1 and S3; auto-save to the library (decision 2); "From Assets" input | M |
| M8 | Import GLB / GLTF / OBJ / FBX into a normalised GLB (decode Draco on import) | M |
| M9 | Cloud 3D through fal with the user's key. First step: confirm endpoints and prices | M |
| M10 | Generation modes: Image, Multi-view (when the model supports it), Text (image engine → 3D, shown as two steps), Photo → relief (D2), Import (M8) | S–M |

Fix on the way: the catalogue text says "textured 3D mesh" for TripoSR, which outputs vertex colours only; `generate_3d` is declared as a tool id but never registered.

## 7. Order

Releases run in the order of section 0. The 2.0 work and track E do not touch the studio pages, so they can start from `main` at any time. Page work (2.2 onward) starts after the Prism restyle is on `main`.

Hard dependencies inside the plan:

- C2's few-step video needs E1, E2 and E4.
- FLUX.3 Klein needs E1 and L1.
- D1–D3 cannot ship before M3.
- D3 needs the pack from R1.
- T8 needs R5 and R6.
- M5 needs a verified three.js template.
- A6–A8 need A3.
- Tracks V and M need track S.

## 8. Tests on real hardware

| # | Test | Machine | Decides |
|---|---|---|---|
| H1 | Updated `sd-cli`, CUDA and Vulkan: Wan 1.3B with each LoRA at 832×480, 49 and 81 frames; sampling time, decode time, VRAM and RAM peaks | 6 GB laptop, T4 16 GB, A10G 24 GB | The video gate; which LoRA |
| H2 | Flux.1 Dev Q8 with and without the E2 flags | T4 16 GB | Whether E2 + E3 fix the out-of-memory bug |
| H3 | Regression after E1: SD 1.5, SDXL, Klein 4B, Wan; progress parsing | 4 GB laptop (Vulkan) | Whether the update can ship |
| H4 | Z-Image-Turbo Q3_K / Q4_0: time, peak VRAM, encoder quality | 4 GB laptop | The low-VRAM default |
| H5 | `torch.cuda.get_arch_list()` on the current runtime, then the `cu130` build and its driver floor | **An RTX 50 card — none available on the current cloud tiers** | R2 (2.0; runs after the fix is built) |
| H6 | TRELLIS.2 q4 and q8 at 512 and 1024: peak VRAM, time, Vulkan build | 6 GB, 8 GB, T4 16 GB | Which tiers get TRELLIS.2 |
| H7 | First-wave tools: BiRefNet fps at 1080p, Real-ESRGAN tile speed, RIFE at 1080p, SAM 2.1 tiny latency in the persistent worker | 4 GB laptop | Tool defaults and warnings |
| H8 | Arabic listening test: Supertonic 3, Nabra (and MOSS-TTS-Nano, ZONOS3-Mini, VoxCPM2 if pulled forward) | Hasan, by ear | The Arabic voice line-up |
| H9 | Arabic transcription on Hasan's own footage; filler-word retention; near-zero-length words before and after A2 | Any | Transcribe defaults |
| H10 | CPU speed on a Windows x86 laptop for Pocket TTS, Parakeet, DPDFNet | CPU laptop | Published figures are Apple Silicon or servers |
| H11 | 1080p turntable with lighting and shadow on software GL; transparent WebM over footage in Studio | A machine with no usable GPU GL backend | Whether M5 is "one click" everywhere |

**2.0 needs H1, H2 and H3 before release** (H1 is the video gate), and H5 once the runtime fix is built. Hasan starts and stops the GPU VM; batch H1 and H2 into one session, together with part (a) of the "Vagon / live re-test list" in `.vidtsx-temp/bugfix/FIXLOG.md`, which covers the same Flux and Wan runs. H6 belongs to 2.4.

## 9. Open items for Hasan

1. **New video models:** 2.0 fixes the video models already in the catalogue. Wan 2.2 A14B, VACE 1.3B, the FastWan GGUF and FLUX 3 Max wait for 2.1. OK, or pull some into 2.0?
2. **Release order of 2.1 to 2.5** (section 0): OK, or reorder?
3. **An RTX 50 machine** for test H5, once the fix is built.
4. **Video Studio list:** are all nine items (V1–V9) in its release?
5. **Arabic cloning:** the first Audio Studio cut clones English only (Pocket TTS). MOSS-TTS-Nano covers 20 languages including Arabic on CPU, and report 05 says its ONNX runtime fits the current Python stack as is. Add it to the Audio Studio release if it passes the listening test (H8)?
6. **FLUX 3 Max** as a cloud video model through fal: add it (mapped to 2.1)?
7. **3D and Audio galleries:** make them views over the asset library too, like Video (one gallery component for all)?
8. **Merge `gpu-e2e-fixes` into `main`** (26 commits, a clean fast-forward, waiting since 2026-11-12) before the 2.0 work starts? Recommended: yes.
9. **L2 and Prism:** build the licence cards and dialog on top of the `prism-restyle` branch, or before it lands?

## 10. Size

**2.0:** my estimate is three to four weeks of build work — one to two for the runtime fix and licensing, plus the video report's six to ten working days for the engine work — and then tests H1–H3 and H5. Part of the engine work already exists on `gpu-e2e-fixes`, so that share may be smaller.

**Everything after 2.0** adds up to roughly five to seven months of solo-developer time before hardware testing. That sum is my arithmetic over the reports' S / M / L sizes and my own estimates; it is not a measured figure.

If a release runs short of time, these are the items I suggest slip to the next one:

| Release | First to slip |
|---|---|
| 2.1 | The after-update image models (Mage-Flow, Iris-3B, MOSS-Image), Qwen-Image-Edit-2511 |
| 2.3 | V6–V9 |
| 2.4 | M9 cloud 3D, M8 import |
| 2.5 | T8 click-to-mask (with R5 and R6), Depth Anything 3, D3 TripoSG |

## 11. Risks

- **Upstream regressions.** `sd-cli` is a rolling release; report 03 lists builds that broke Wan between September and October. Pin only after H3.
- **Single-maintainer projects.** `trellis.cpp` has one maintainer.
- **The speech-engine update is breaking.** Every existing voice must be re-verified.
- **Decode time for video is still unproven** even after the fixes; the gate exists for that reason.
- **RTX 50 support is unconfirmed** in both directions until H5.
- **Python 3.11 is ageing** (NumPy 2.5 dropped it). 2.0 stays on 3.11; whether the 2.5 base moves to 3.12 is decided at the start of track R.
- **Viewer and render can drift** in 3D Studio unless the look is one shared module (M4).
- **Spend.** Variations and Auto multiply cloud cost; V7 carries the confirmation.

## 12. What was checked in the code

Confirmed by reading the repo on 2026-11-17 (branch `end-to-end-p0`):

- `chooseVariant()` in `ai-runtime/preflight.ts` never looks at the GPU generation.
- The video runner never sends `--vae-tiling` or `--temporal-tiling`; video defaults are 20 steps with CFG; only the Vulkan zip of `master-778-c00a9e9` is installed.
- The image runner sends `--lora-multiplier` and has no `-r` flag; Klein 4B is marked `reference: false`; Klein 9B is marked `recommended`.
- `GlbViewer.tsx` uses `<Stage environment="city">`.
- `sherpa-onnx-node` is `^1.12.35`; whisper.cpp is `v1.8.3`; two Remotion packages use `^`.

**Correction, same day.** These hold on `main` and `end-to-end-p0`. On the unmerged `gpu-e2e-fixes` branch three of them are already different: the video runner sends `--vae-tiling` when its memory plan asks for it, the image side has an offload planner that counts companion files, and saved transcripts keep words and speakers. Still true on that branch: the engine pin and the Vulkan-only build, the `--lora-multiplier` flag, the 20-step video defaults, and `chooseVariant()`.

Everything else in the reports is the research agents' finding and has not been re-checked. Reports 02, 03 and 05 describe `main` and do not know about `gpu-e2e-fixes`.

## 13. Research files

| File | Contents |
|---|---|
| `research/01-python-runtime.md` | Runtime architecture, GPU coverage, the first and second wave of tools |
| `research/02-image-models.md` | Image models by tier with exact files, catalogue clean-up, engine work |
| `research/03-video-models.md` | Why local video is slow, the few-step line-up, the engine fixes, the gate |
| `research/04-3d-models.md` | 3D models, compiled-extension findings, licences |
| `research/05-audio-studio.md` | Audio Studio proposal, model picks per tier, consent, ship waves |
| `research/06-video-studio-page.md` | Video Studio audit and proposal |
| `research/07-3d-studio-page.md` | 3D Studio audit and proposal, the 3D-to-video path |

Earlier research these reports correct: `docs/local-python-models-research.md`, `docs/local-audio-models-research.md`, `docs/local-3d-models-research.md`, `docs/local-video-models-research.md` (all 2026-07 to 2026-09). Where they disagree, the files above win.
