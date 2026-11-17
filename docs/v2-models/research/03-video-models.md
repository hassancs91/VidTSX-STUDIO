<!--
Research report: Local video generation models and the video engine.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Local video models for V2.0: research report (2026-11-17)

Nothing in the repo was edited. Everything below was checked today against GitHub and Hugging Face (API file listings, licence tags, release assets, issue threads). Numbers marked "est." are my derivations, not measurements.

## 1. Straight answer

**sd-cli as pinned is not good enough. A bumped, reconfigured sd-cli is good enough for a narrow V2.0 scope: the Wan family at 480p, 3–5 second clips, few-step sampling.** Everything beyond that (720p on 8 GB or less, Kandinsky 6, FramePack, Wan Animate) needs the Python lane, which only reaches NVIDIA cards. I recommend a hybrid, with a measurement gate before V2.0 (section 7).

**The V1 failure is a known upstream behaviour plus our own settings.**

- **Decode wall is upstream.** sd.cpp discussion #868 (2025-09-30) reports "832x480 requires 20895.80 MB VAE compute buffer for a 2 second video" and 27 min 15 s with `--vae-on-cpu`. We measured a 20,624 MiB decode peak on the A10G and 29 minutes on the 6 GB laptop. Issue #2118 (2026-10-10) puts the Wan VAE decode workspace at "~7.8–22 GB".
- **The pinned build cannot tile Wan in time.** In `master-778-c00a9e9` (2026-07-14) the help text for `--temporal-tiling` reads "for LTX video VAE decode". At master it covers all supported video VAEs. Our runner also never passes `--vae-tiling`.
- **Our defaults are the slow path.** 20 steps with CFG is 40 transformer passes; the distilled variants need 3–4. The panel asks for 81 or 121 frames.
- **We ship the Vulkan build to NVIDIA cards.** The release also has a CUDA 12 build, and upstream's recent speed work targets CUDA (native SageAttention, 2026-09-20).
- **Our retry ladder samples everything again**, then decodes on the CPU.

**For keeping sd-cli**

- Per-pass speed is acceptable: we measured about 17 s per step for 1.3B on the A10G and 45 s on the T4, each step being two passes.
- It is one 30 MB binary, runs on any GPU vendor, has a macOS Metal build, and needs no Python.
- Since our pin upstream added: HunyuanVideo 1.5 (07-18), LTX-2.5 and temporal tiling for all video VAEs (08-30), single-GPU auto-fit (09-06), a decode tiling fallback (09-10), Wan 2.2 S2V (09-13), smaller tiles on out-of-memory retry (10-10), grouped temporal decode for the 5B (10-23), and RelayVSR / SeedVR2 video upscalers (11-07/08).
- Every flag our runner passes still exists at master (checked in `examples/common/common.cpp`).

**Against relying on it alone**

- Decode stays slow even when it works: #2118 measured 104 s to decode 33 frames at 480×832 on a 12 GB RTX 5070 Ti laptop with CUDA (138.9 s end to end with `--offload-to-cpu`, 402.9 s with the default auto-fit).
- It is a rolling release with regressions: #1976 shows Wan 2.2, LTX-2.5 and MiniMax-H3 broken on 16 GB Vulkan cards between 2026-09-14 and 2026-10-23.
- Open fidelity and plumbing bugs: #2220 (LTX-2.5 distilled ignores the prompt past about 25 frames), #1579 (LTX-2.3 dev motion distortion that ComfyUI does not show), #1817 (the Wan tiny decoder asked for 17 GB), #2233 (WebM audio is raw PCM that players drop), #1284 (`--vae-tiling` crashes Wan 2.2 I2V A14B encode).
- No FramePack, Kandinsky, LTX-Video 2B (#2138 open) or Wan Animate.

## 2. What to add for V2.0, by tier

All files are public and ungated; sizes are from the Hugging Face API. Times are est. until measured.

| Tier | Default pick | Exact files | Settings | Engine needs |
|---|---|---|---|---|
| **6 GB or less** | **Wan 2.1 T2V 1.3B Q4 (already in catalogue) + a 4-step LoRA.** Text to video only. | `Kijai/WanVideo_comfy`: `LoRAs/rCM/Wan_2_1_T2V_1_3B_480p_rCM_lora_average_rank_64_bf16.safetensors` (186,946,252 B), or `LoRAs/Wan2_1_self_forcing_1_3B/Wan2_1_self_forcing_dmd_1_3B_lora_rank_32_fp16.safetensors` (91,233,416 B). Tiny decoder `taew2_1.safetensors` (22,642,902 B) from `madebyollin/taehv` (MIT). | 832×480 or 480×480, 49 frames, 4 steps, CFG 1. About 4.2 GB total download. | sd-cli bump, LoRA companion, tiled or tiny decode, text encoder on CPU |
| **8 GB** | **FastWan 2.2 TI2V 5B** (3-step, text and image to video, Apache-2.0) | `Green-Sky/FastWan2.2-TI2V-5B-FullAttn-GGUF`: `FastWan2.2-TI2V-5B-q6_k.gguf` (4,210,247,200 B). Or keep our `Wan2.2-TI2V-5B-Q4_0.gguf` and add `Kijai/WanVideo_comfy`: `FastWan/Wan2_2_5B_FastWanFullAttn_lora_rank_128_bf16.safetensors` (660,874,456 B). `taew2_2.safetensors` (22,848,048 B). | 3 steps, CFG 1, 24 fps, 832×480 by default, 1280×704 optional | Same, plus `--temporal-tiling` with `temporal_decode_frames` |
| **12 GB** | **Wan 2.1 14B Q4 (both already in catalogue) + LightX2V 4-step LoRAs** | `Kijai/WanVideo_comfy`: `Lightx2v/lightx2v_T2V_14B_cfg_step_distill_v2_lora_rank64_bf16.safetensors` (630,697,104 B) and `Lightx2v/lightx2v_I2V_14B_480p_cfg_step_distill_rank64_bf16.safetensors` (738,005,744 B) | 4 steps, CFG 1, 480p, 81 frames, `--offload-to-cpu`, 32 GB RAM | Same |
| **16–24 GB** | **Wan 2.2 A14B I2V and T2V + LightX2V 4-step** (the open quality leader; first + last frame works in sd.cpp) | `QuantStack/Wan2.2-I2V-A14B-GGUF`: `HighNoise/...-Q4_K_S.gguf` and `LowNoise/...-Q4_K_S.gguf` (8,748,151,296 B each). `lightx2v/Wan2.2-Distill-Loras`: `wan2.2_i2v_A14b_high_noise_lora_rank64_lightx2v_4step_1022.safetensors` (634,645,944 B) and the `low_noise` twin (739,472,104 B). T2V: `QuantStack/Wan2.2-T2V-A14B-GGUF` Q4_K_S (8,746,512,896 B each) + the `t2v ... 1217` LoRAs (613,518,320 B each). | 2 + 2 steps, CFG 1 | Multi-file profiles (`--high-noise-diffusion-model`) |

Further additions, in priority order:

1. **Wan 2.1 VACE 1.3B** (`samuelchristlie/Wan2.1-VACE-1.3B-GGUF`, `Wan2.1-VACE-1.3B-Q4_0.gguf`, 1.29 GB): reference image to video at the 1.3B cost. This is the only route to image-guided clips on 6 GB besides LingBot.
2. **Kandinsky 6.0 Lite distilled** (released 2026-10-06, 3B, MIT): 5 seconds at 480p with synchronized 44 kHz audio and lip-sync in 10 steps. Python lane only, and the best new permissive model for 12–16 GB.
3. **LTX-2.5 distilled** (weights 2026-07-23, 22B): `unsloth/LTX-2.5-GGUF`, `distilled/ltx-2.5-22b-distilled-Q4_K_M.gguf` (13.58 GB) + conv video VAE (1.45 GB) + audio VAE (0.36 GB). Hold it for now: the only ungated text encoder is a 26.26 GB BF16 file (the quantized GGUF repo is gated), and #2220 is open. Keep LTX-2.3 Distilled as the audio pick.

## 3. Remove or demote

- **Take `recommended` off every entry that has never produced a clip on real hardware.** Only `wan21-t2v-1.3b-q4` has, and only at 2 seconds 480×480.
- **`ltx23-dev-22b-q4`: demote to advanced or remove.** 20 steps with CFG on a 22B model is the slowest path we list, and #1579 is open.
- **`wan22-ti2v-5b-q4` (20-step): replace as the default by FastWan.** Keep the file as the base for the LoRA route.
- **`lingbot-dense-1.3b`: demote.** The maker describes the family as built for embodied intelligence (robotics), not general b-roll.
- **`wan21-t2v-1.3b-q8`: keep, not default.**
- **Fix the minimums.** `minVramGB`/`minRamGB` for the 5B and 14B are wrong per V1. The fit badge must count decode and RAM, and defaults must drop to 49–81 frames.
- **Do not add Wan 2.2 TI2V 5B Turbo** (`hum-ma/...-Turbo-GGUF`). The GGUF repo is tagged Apache-2.0, but the source repo `quanhaol/Wan2.2-TI2V-5B-Turbo` ships `LICENSE.md` as CC BY-NC-SA 4.0 (non-commercial).

## 4. Engine work

### sd-cli lane: about 6–10 working days, medium risk

1. **Bump the pin** to a build at or after `master-995` (2026-10-23, the first build confirmed fixed in #1976). The candidate is `master-1106-532d2c1` (2026-11-16). Pin only after our own regression pass.
2. **Ship two variants.** `sd-master-…-bin-win-cuda12-x64.zip` (412 MB) plus `cudart-sd-bin-win-cu12-x64.zip` (563 MB) for NVIDIA; the Vulkan zip (30 MB) for everything else.
3. **Memory flags.** `--offload-to-cpu --max-vram -1` (upstream's own recommendation), `--vae-tiling --temporal-tiling`, and for the 5B `--extra-tiling-args temporal_tile_frames=4,temporal_decode_frames=2`. Offer `--tae` as a "fast decode" option. Keep the text encoder on CPU on 8 GB or less.
4. **Few-step support.** A new `lora` companion kind, `--lora-model-dir`, `<lora:name:1.0>` appended to the prompt, `--cfg-scale 1`, 3–4 steps.
5. **Two-file profiles** for A14B (`--high-noise-diffusion-model`, `--high-noise-steps`).
6. **Retry ladder.** Never sample again after a decode failure; retry the decode with smaller tiles or the tiny decoder, and log it.
7. **Audio container.** Write MKV or AVI and remux with our ffmpeg (#2233).

Risk: upstream regressions, and decode time is still unproven on our cards.

### Python lane: about 3–4 weeks for Wan plus one audio model, medium-high risk

- **Runner: diffusers 0.43.0** (2026-11-12, Apache-2.0, Python 3.11 or newer). It has pipelines for Wan 2.1/2.2, VACE, Animate-2, LTX-2.5, Kandinsky 6 and Motif.
- **Packages for a new runtime version:** `diffusers==0.43.0`, `accelerate==1.16.0`, `gguf==0.19.0`, `sentencepiece`, `ftfy`, `protobuf`; optionally `bitsandbytes==0.50.2` (has a Windows wheel). No compiled dependencies: torch 2.14 built-in attention is enough.
- **Leave out:** `flash-attn` (no Windows wheel on PyPI) and SageAttention 2 (third-party Windows wheels that need `triton-windows`).
- **Memory tools:** GGUF transformer loading, group offloading, model CPU offload, VAE tiling, text encoder on CPU.
- **Not WanGP.** Its "WanGP Community License 2.0" forbids embedding in a paid product, `mmgp` is GPL-3.0, and it pins torch 2.10 / cu130 with its own kernel wheels.
- **Headless ComfyUI is the fallback.** It is the most battle-tested low-VRAM runner, but it is GPL-3.0 and a heavy dependency set. That is Hasan's call.
- **Risks:** nobody upstream tests torch 2.14 (WanGP avoids 2.8 for RAM leaks and 2.9 for slow Conv3D); Windows spilling into shared GPU memory; GTX 10/16 cards producing black frames (WanGP #2301); NVIDIA only, so no Mac.

## 5. Candidate table

| Model | Released | Params | Best at | Licence | Fits from | Speed evidence | sd.cpp | Python lane |
|---|---|---|---|---|---|---|---|---|
| Wan 2.1 T2V 1.3B + rCM or Self-Forcing LoRA | 2025-02 | 1.3B | Draft b-roll, 480p, 16 fps, 5 s | Apache-2.0 (rCM and Self-Forcing code repos Apache-2.0) | 4–6 GB | est. 35 s sampling on A10G, 90 s on T4, from our per-step times; decode unmeasured | Yes | `WanPipeline` |
| FastWan 2.2 TI2V 5B | 2025-08 | 5B | Text + image to video, 720p 24 fps, 3 steps | Apache-2.0 | 8 GB (6 GB at Q4, est.) | Base 5B: under 9 min for 5 s 720p on a 4090 (official, 50 steps). One blog test: 11 min on a 3070 Ti 8 GB at 20 steps. est. 2–3 min with 3 steps | Yes (Wan 2.2 5B architecture) | Yes |
| Wan 2.1 14B T2V / I2V + LightX2V | 2025-02 / 07 | 14B | Quality 480p | Apache-2.0 | 12 GB + 32 GB RAM | est. 3 min sampling on A10G | Yes | Yes |
| Wan 2.2 A14B + LightX2V 4-step | 2025-07 / 10 | 2 × 14B | Best open quality, first + last frame | Apache-2.0 | 16 GB (12 GB with offload, est.) | One blog test: about 3 min for 480×480×81 on an 8 GB laptop in ComfyUI | Yes (two files) | Yes |
| Wan 2.1 VACE 1.3B | 2025-05 | 1.3B | Reference image, control video | Apache-2.0 | 6 GB | none found | Yes | `WanVACEPipeline` |
| LTX-2.5 distilled | 2026-07 | 22B | Native audio, 8 steps, multishot | LTX-2.x Community (free under $10M revenue); licence dialog | 16 GB | none reliable | Yes, with #2220 open | Yes |
| Kandinsky 6.0 Lite distilled | 2026-10-06 | 3B (+ 8.3B text encoder; 27.8 GB download) | Audio + video, lip-sync, 480p, 5 s | MIT | 12–16 GB | Official: 173.7 s on a 5060 Ti 16 GB, 68.0 s on a 4090 | No | `Kandinsky6TI2VAPipeline` |
| HunyuanVideo 1.5 480p I2V (step-distilled) | 2025-11 / 12 | 8.3B | Motion quality | Tencent community (excludes EU, UK, South Korea, per our September doc; not re-read today) | 14 GB with offload (official) | Official: 75 s on a 4090 | Yes, since 07-18 | Yes |
| FramePack / F1 | 2025-04 / 05 | 13B | Long image-to-video at constant 6 GB | Code Apache-2.0; weights untagged and derived from HunyuanVideo | 6 GB | Official: 2.5 s per frame on a 4090, laptops 4–8× slower; est. 25–50 min per 5 s on a 6 GB laptop | No | Yes |
| Wan 2.2 Animate-2 | 2026-07 / 08 | 14B | Character animation from a driving video | Apache-2.0 | 16–24 GB (est.) | none found | No | Yes |
| LTX-Video 0.9.8 2B distilled | 2025-07 | 2B | Fastest small model | Lightricks open-weights licence (tag "other"; read before use) | 6–8 GB (est.) | none found | No (#2138) | Yes |

## 6. Excluded, and why

- **MiniMax-H3** (2026-08-02, 33B; includes Pika-H3-Flex, FastH3, Singularity): the licence excludes the EU, UK, South Korea and USA. It is the most used open video model today, so revisit if Hasan wants a territory dialog.
- **Wan 2.5 / 2.6 / 3.0:** no weights. The Wan-AI organisation's newest repos are Animate-2 and Wan-Dancer (July–August 2026).
- **Sulphur-2:** an uncensored LTX-2.3 finetune with no stated licence.
- **MobileWan** (Qualcomm, 2026-07): research use, text to video only.
- **Motif-Video 2B:** Apache-2.0, but 12.5–15 GB peak and about 14.5 s per step on a 4090, so it gains nothing over Wan.
- **SANA-Video 2.0 5B, NAVA, Vimoo 1.0, WaveForcing 1.3B, LongLive:** research code with no GGUF and no Windows path. Worth watching.
- **PAN2 (29B), Kandinsky 6 Pro (29B), LingBot MoE 30B, Krea Realtime, MAGI-1, LongCat-Video, Ovi:** too heavy for our tiers or off-purpose.
- **SkyReels V2 / V3:** Skywork licence.
- **CausVid LoRAs:** no clear licence.
- **Mochi, Pyramid Flow, CogVideoX:** dated.
- **TurboDiffusion:** compiled kernels, no Windows.
- **AnimateDiff** (in sd.cpp since 07-14): runs on 4 GB but gives 2023-level quality. Only as a last-resort tier.

## 7. Measure on real hardware before deciding

1. Bumped sd-cli (CUDA and Vulkan) on the 6 GB laptop, the T4 and the A10G: Wan 1.3B with each LoRA at 832×480×49 and ×81. Record sampling time, decode time, VRAM and RAM peaks.
2. Decode alone: full VAE with spatial + temporal tiling against `taew2_1` / `taew2_2` (is #1817 fixed?), plus a quality check by eye.
3. Whether sd.cpp loads the Kijai-format LoRAs on quantized GGUF files, and which 1.3B LoRA looks better.
4. FastWan 5B at 480p and 720p on 8 GB, and whether 480p output is acceptable from a 720p-trained model.
5. CUDA against Vulkan on the same NVIDIA card.
6. The same two clips through a diffusers script on the cu126 stack with torch 2.14 (VAE decode speed, RAM).
7. **Gate:** if the bumped sd-cli cannot finish a 5-second 480p clip in about 5–8 minutes on 6–8 GB, move Wan to the Python lane for NVIDIA in V2.0.

## 8. Sources

- sd.cpp releases and assets: https://github.com/leejet/stable-diffusion.cpp/releases
- sd.cpp docs: https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/models/wan.md · https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/guides/performance.md · https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/guides/backend.md · https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/models/ltx2.md · https://github.com/leejet/stable-diffusion.cpp/blob/master/docs/models/taesd.md
- sd.cpp threads: https://github.com/leejet/stable-diffusion.cpp/discussions/868 · issues https://github.com/leejet/stable-diffusion.cpp/issues/2118 · /1976 · /2220 · /1579 · /1817 · /2233 · /1284 · /2138
- FastWan: https://huggingface.co/Green-Sky/FastWan2.2-TI2V-5B-FullAttn-GGUF · https://huggingface.co/FastVideo/FastWan2.2-TI2V-5B-FullAttn-Diffusers
- LoRAs and decoders: https://huggingface.co/Kijai/WanVideo_comfy · https://huggingface.co/lightx2v/Wan2.2-Distill-Loras · https://github.com/madebyollin/taehv · https://github.com/NVlabs/rcm · https://huggingface.co/gdhe17/Self-Forcing
- Wan: https://huggingface.co/QuantStack/Wan2.2-I2V-A14B-GGUF · https://huggingface.co/QuantStack/Wan2.2-T2V-A14B-GGUF · https://huggingface.co/samuelchristlie/Wan2.1-VACE-1.3B-GGUF · https://github.com/Wan-Video/Wan2.2 · https://huggingface.co/Wan-AI
- Turbo licence: https://github.com/quanhaol/Wan2.2-TI2V-5B-Turbo/blob/main/LICENSE.md · https://huggingface.co/hum-ma/Wan2.2-TI2V-5B-Turbo-GGUF
- LTX: https://huggingface.co/Lightricks/LTX-2.5 · https://huggingface.co/unsloth/LTX-2.5-GGUF · https://huggingface.co/elix3r/gemma4-12b-with-proj-ltx-2.5-GGUF · https://huggingface.co/Lightricks/LTX-Video
- Kandinsky 6: https://github.com/kandinskylab/kandinsky-6 · https://huggingface.co/kandinskylab/Kandinsky-6.0-Lite-distill-5s-Diffusers
- MiniMax-H3: https://huggingface.co/MiniMaxAI/MiniMax-H3 · https://huggingface.co/MiniMaxAI/MiniMax-H3/blob/main/LICENSE
- HunyuanVideo 1.5: https://github.com/Tencent-Hunyuan/HunyuanVideo-1.5 · https://huggingface.co/jayn7/HunyuanVideo-1.5_I2V_480p-GGUF
- FramePack: https://github.com/lllyasviel/FramePack
- Runners: https://github.com/deepbeepmeep/WanGP (README, `docs/INSTALLATION.md`, `LICENSE.txt`, issue #2301) · https://github.com/deepbeepmeep/mmgp · https://github.com/huggingface/diffusers/releases · https://huggingface.co/docs/diffusers/main/en/api/pipelines/wan · https://github.com/ModelTC/LightX2V · https://github.com/thu-ml/TurboDiffusion
- Other models: https://huggingface.co/Motif-Technologies/Motif-Video-2B · https://huggingface.co/Qualcomm-AI-Research/mobilewan · https://huggingface.co/SulphurAI/Sulphur-2-base · https://huggingface.co/IFM/PAN2 · https://huggingface.co/Efficient-Large-Model/SANA-Video_2.0_5B_720p · https://huggingface.co/baidu/NAVA · https://huggingface.co/Vimoo-AI/Vimoo-1.0 · https://huggingface.co/SJTU-DENG-Lab/WaveForcing-1.3B · https://huggingface.co/robbyant/lingbot-video-moe-30b-a3b
- Blog timings (unverified): https://www.alexanderharte.com/wan-2-2-comfyui-guide/ · https://www.thundercompute.com/blog/wan-2-2-comfyui-ai-video-model
- Repo files read: `d:\repos\VidTSX-STUDIO\src\local-video-engine\model-registry.ts`, `video-cli-runner.ts`, `video-engine.ts`, `types.ts`; `d:\repos\VidTSX-STUDIO\src\main\services\sdcli-install.ts`, `sdvideo-init.ts`, `sdvideo-preflight.ts`; `d:\repos\VidTSX-STUDIO\docs\local-video-models-research.md`; `d:\repos\VidTSX-STUDIO\docs\local-python-models-research.md`; `d:\repos\VidTSX-STUDIO\scripts\ai-runtime\README.md`; `d:\repos\VidTSX-STUDIO\.vidtsx-temp\gpu-e2e\wt\docs\gpu-e2e\test-log.md`
