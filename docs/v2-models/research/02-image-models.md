<!--
Research report: Local image generation and editing models.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Local image models for V2.0 — research report (2026-11-17)

Nothing here was run on hardware. Facts come from Hugging Face API/model cards and the stable-diffusion.cpp (sd.cpp) repo, read today. Times marked "est." are my extrapolations.

## Bottom line

- **Z-Image-Turbo is the must-add, and it needs no engine change.** It is Apache 2.0, runs on the sd-cli build we already pin, and reuses two files the catalogue already knows (Klein 4B's Qwen3-4B encoder and the FLUX.1 VAE).
- **Local instruction editing is already within reach.** FLUX.2 Klein 4B edits with `-r <image>`; our runner never passes that flag and the catalogue marks Klein `reference: false`.
- **An sd-cli bump (master-778, 2026-07-14, to master-1106, 2026-11-16; 328 commits) unlocks the newest small models**: FLUX.3 Image Klein, Mage-Flow, Iris-3B, MOSS-Image, plus Vulkan memory fixes.
- **No Python runner is needed for 2.0.** Every model worth adding runs in sd.cpp.
- **Five current catalogue entries are non-commercial**, including one marked recommended (Klein 9B).
- **Likely cause of bug I1 (not verified):** `sdimage-preflight.ts` sizes only the diffusion file plus 1.5 GB and ignores companions. Flux.1 Dev Q8 grades "ok" on a 16 GB card (14.3 GB), so no offload flag is sent, and sd-cli then also loads the 4.9 GB T5 encoder.

## 1. What to add, by tier

| Tier | Default pick | Also add |
|---|---|---|
| ≤4 GB | FLUX.2 Klein 4B Q4_0 (already shipped; 4 steps; generates and edits) | **Z-Image-Turbo Q4_0** (or Q3_K) as the quality/text option |
| 6–8 GB | **Z-Image-Turbo Q6_K / Q8_0** | ERNIE-Image-Turbo Q4_0; after the bump: Mage-Flow Turbo + Edit Turbo, Iris-3B Turbo, FLUX.3 Klein Q4_K (licence dialog) |
| 12 GB | Z-Image-Turbo Q8_0 (FLUX.3 Klein Q8_0 once the licence dialog exists) | ERNIE-Image-Turbo Q8_0, Z-Image (base) Q8_0, MOSS-Image SFT, Chroma1-HD |
| 16–24 GB | FLUX.3 Klein Q8_0 (dialog); editing: Qwen-Image-Edit-2511 Q4_K_M + Lightning LoRA | Qwen-Image-Layered (transparent layers), Krea 2 Turbo (dialog), HiDream-O1 Dev |

Exact files (bytes from the HF tree API; take sha256 from `lfs.oid` at `https://huggingface.co/api/models/<repo>/tree/main`):

- **Z-Image-Turbo** — `leejet/Z-Image-Turbo-GGUF`: `z_image_turbo-Q3_K.gguf` 3,143,559,104; `-Q4_0` 3,683,370,944; `-Q6_K` 5,263,239,104; `-Q8_0` 6,577,440,704.
  - Encoder: `unsloth/Qwen3-4B-GGUF` → `Qwen3-4B-Q4_0.gguf` 2,375,773,472. Comfy-Org ships the byte-identical `qwen_3_4b.safetensors` for Z-Image and Klein 4B.
  - VAE: our existing `FLUX1_VAE` (same sha256 as Comfy-Org/z_image_turbo's `ae.safetensors`).
  - Flags: `--cfg-scale 1 --steps 8`, euler.
- **Z-Image (base)** — `unsloth/Z-Image-GGUF`: `z-image-Q4_K_M.gguf` 3,850,115,136; `-Q8_0` 7,224,707,136. CFG 5, same companions.
- **ERNIE-Image-Turbo** — `unsloth/ERNIE-Image-Turbo-GGUF`: `ernie-image-turbo-Q4_0.gguf` 4,762,747,584; `-Q8_0` 8,694,907,584.
  - Encoder: `unsloth/Ministral-3-3B-Instruct-2512-GGUF` → `…-Q4_K_M.gguf` 2,146,497,824.
  - VAE: FLUX.2 VAE (below). Flags: CFG 1, 8 steps.
- **FLUX.2 VAE, ungated** — `Comfy-Org/flux2-klein-4B/split_files/vae/flux2-vae.safetensors` 336,211,292. Our `FLUX2_VAE` and the Klein Qwen encoders have no `downloadUrl` today, so Klein is not one-click.
- **FLUX.3 Image Klein** — `leejet/flux-3-image-klein-GGUF` (ungated; the BFL repo is click-through gated): `flux3-image-klein-Q4_K.gguf` 3,514,023,104; `-Q8_0` 6,151,716,032.
  - Encoder: `Qwen/Qwen3-VL-4B-Instruct-GGUF` → `Qwen3VL-4B-Instruct-Q4_K_M.gguf` 2,497,281,664. VAE: FLUX.2.
  - Flags: CFG 1, 16 steps; edit with `-r` (up to 10 references).
- **Mage-Flow** — `Comfy-Org/Mage-Flow` (MIT, ungated): `mage_flow_turbo_bf16.safetensors` 8,231,536,760 or `…_int8_convrot` 4,159,146,840; `mage_flow_edit_turbo_*` same sizes; `vae/mage_flow_vae_bf16.safetensors` 345,053,056.
  - Encoder: Qwen3-VL-4B as above; editing also needs `mmproj-Qwen3VL-4B-Instruct-Q8_0.gguf` 453,974,304 via `--llm_vision`.
  - GGUFs exist only from small third parties (`johnsor/Mage-Flow-Edit-Turbo-GGUF`, Q5_K 2.84 GB).
- **Iris-3B Turbo** — `speridlabs/iris-3b` → `turbo/model.safetensors` 5,975,089,200. No VAE (pixel-space); Qwen3-VL-4B encoder; 4 steps.
- **Qwen-Image-Edit-2511** — `unsloth/Qwen-Image-Edit-2511-GGUF`: `…-Q4_K_M.gguf` 12,842,830,432 (Q3_K_M 9.9 GB, Q2_K 7.7 GB).
  - LoRA: `lightx2v/Qwen-Image-Edit-2511-Lightning` → `…-4steps-V1.0-bf16.safetensors` 849,608,296.
  - Encoder: `mradermacher/Qwen2.5-VL-7B-Instruct-GGUF` Q4_K_M 4,683,072,512 + `mmproj-Q8_0` 853,119,712.
  - VAE: `Comfy-Org/Qwen-Image_ComfyUI/split_files/vae/qwen_image_vae.safetensors` 253,806,246.
  - Required flag: `--model-args qwen_image_zero_cond_t=true`.
- **MOSS-Image SFT** — `leejet/MOSS-Image-SFT-GGUF` Q4_0 3,327,400,800; encoder `unsloth/Qwen3.5-9B-GGUF` Q4_K_M 5,680,522,464; plus `tokenizer.json` (`--tokenizer`) and the VAE from `Comfy-Org/MOSS-Image`.
- **Chroma1-HD** — `silveroxides/Chroma1-HD-GGUF`; companions are our existing T5-XXL and FLUX.1 VAE.

## 2. Current catalogue: outdated or problematic

**Non-commercial weights (remove, or hold for the licence dialog):**

| Entry | Licence (HF tag) |
|---|---|
| `flux2-klein-9b-q4` (marked recommended) | flux-non-commercial-license |
| `flux-dev-*`, `flux-fill-dev-q4` | FLUX.1 [dev] non-commercial |
| `flux-mini-q4` | flux-1-dev-non-commercial-license |
| `sdxl-turbo-q8` | sai-nc-community |

SD 3.5 is under Stability's community licence (free under $1M revenue; not re-checked today), so it is a dialog candidate too.

**Outdated (demote or drop):**
- SD 3.5 Medium/Large/Turbo (8.9–15.9 GB): Z-Image-Turbo is better at 3.7–6.6 GB.
- Flux.1 Schnell Q2_K/Q3_K and the 23.8 GB full file: keep Schnell Q4/Q8 only as legacy Apache options.
- BK-SDM-Tiny and SD 1.5 base "recommended" flags: keep as CPU/test models, unflagged.
- SD 1.5 and SDXL fine-tunes stay useful (LoRA ecosystem, CPU); an anime SDXL pick is optional (see §5).

## 3. Engine work

| Item | What | Effort | Risk |
|---|---|---|---|
| A. New families on the current pin | Add `zimage`, `ernie`, `qwen_edit`, `chroma` families and `llm_vision` / `tokenizer` companion kinds; add flags `-r` (repeatable), `--llm_vision`, `--flow-shift`, `--model-args`, `--diffusion-fa`, `--vae-tiling`. | 3–5 days | Low |
| B. Memory defaults | Always send `--offload-to-cpu` for T5/LLM-encoder families (upstream says it costs no speed); add `--max-vram -1`; count companions in `fit.ts`. | 1–2 days | Low; likely fixes I1 |
| C. Fix the LoRA path | `--lora-multiplier` does not exist in sd-cli (pin or latest; unknown arguments are an error), and `--lora-model-dir` takes a directory. Strength goes in the prompt as `<lora:name:0.8>`. Add a `loras/` folder per family. | 1–2 days | Low |
| D. Bump to master-1106-532d2c1 | Asset `sd-master-532d2c1-bin-win-vulkan-x64.zip`, 30,312,081 bytes. Gains listed below. | 2–3 days plus regression | Medium |
| E. Later | CUDA build as an optional download (412 MB + 563 MB runtime); keep `sd-server` resident so 4–8-step models don't reload per image (we delete `sd-server.exe` at install); Mac build (Darwin arm64 zips exist). | — | — |

What the bump (D) brings:
- Models: FLUX.3 Klein (10-15), Mage-Flow (07-22), Iris-3B (10-09), MOSS-Image (10-16), Qwen-Image 2.1, PixArt.
- Tools: IP-Adapter for SD 1.5/SDXL, ADetailer, ControlNet for Z-Image-Turbo (10-24) and SDXL Union (11-07), MoSR upscaler, INT8/INT4 weights.
- Memory: single-GPU auto-fit on by default, VAE-decode retry on out-of-memory, Vulkan small-heap and capacity fixes.
- Windows: UTF-8 model paths (10-16), which matters for non-ASCII user names.
- Speed: batched CFG, automatic flash attention.

What the bump changes or risks:
- `--auto-fit` goes from an opt-in flag to `on|off`, default on. `--max-vram 0` changes meaning. `--stream-layers` and `--disable-auto-resize-ref-image` are removed (we use neither).
- Log output changed (remaining-time display), so re-test `parseProgress`.
- Open upstream bugs: Vulkan DEVICE_LOST on a GTX 1080 with SD 1.5 (#2295, Nov 2026); FLUX.3 Klein garbled above 768² on a Radeon iGPU (#2192); a 2× slowdown on Turing cards, which includes GTX 16xx (#1818, already present in our pin).

**Python lane:** not required. It would only serve SANA, Lumina 2/NewBie, Kandinsky 5, HunyuanImage, CogView4 or Kolors, none of which beats the list above on low VRAM. A diffusers runner would be about 2–3 weeks plus 2–3 GB of wheels (est.).

## 4. Candidates

Speed data points for sd.cpp (community, discussion #1026): Z-Image-Turbo ran at 35 s/step at 1024² on an RX 470 4 GB, 2.17 s/step at 512² on an RTX 3050 laptop, and 1.19 s/step at 512² on an RTX 2070.

| Model (released, size, licence) | Best at | Runs on | VRAM and time at 1024² | Known problems |
|---|---|---|---|---|
| Z-Image-Turbo (2025-11-25, 6B, Apache) | Photoreal, good English/Chinese text, 8 steps | Pin | Upstream: 4 GB or less. est. 4 GB 1.5–4 min; 8 GB 30–45 s; 12 GB 10–25 s | Turing slowdown #1818 |
| Z-Image base (2026-01-23, 6B, Apache) | Negative prompts, variety, LoRA base | Pin | CFG doubles the work; est. 4–6× Turbo's time | Quantized files give black images on some GPUs (#1253, open) |
| FLUX.2 Klein 4B edit (2026-01-14, 4B, Apache) | Fast generate + instruction edit, multi-reference | Pin (`-r`) | est. about half of Z-Image-Turbo's time | Silent grey image when VAE decode runs out of memory on Vulkan (#1220); use `--vae-tiling` |
| ERNIE-Image-Turbo (2026-04-02, 8B, Apache) | Posters, dense text, layouts; 8 steps | Pin | Upstream: 4 GB or less. est. 1.3× Z-Image-Turbo | Low adoption (2.9k downloads); benchmarks self-reported |
| FLUX.3 Image Klein (2026-10-15, 5.6B, FLUX Kommunity: free commercial under $5M revenue) | Best small all-rounder; edit, 10 references, 16 steps | Bump | Vendor: under 9 s on an RTX 4070 (INT8, ComfyUI). est. sd.cpp 8 GB 60–90 s; 4 GB not advised | Needs licence dialog; young on Vulkan (#2192) |
| Mage-Flow Turbo / Edit Turbo (2026-07-22, 4B, MIT) | 4-step generate and edit, 512–2048 native | Bump | Vendor: 0.59 s on an A100. est. similar to Klein 4B | No first-party GGUF; INT8 file needs GPU support on Vulkan |
| Iris-3B Turbo (2026-10-05, 3B, Apache) | 4 steps, no VAE (no decode memory spike) | Bump | Unmeasured; 6 GB file | Weak on dense text; very new (680 downloads) |
| MOSS-Image SFT (2026-10-16, 5B, Apache) | Long exact text, JSON layouts | Bump | 50 steps with CFG: slow; 5.7 GB encoder | 8-step distill LoRA needs a custom sampler |
| Qwen-Image-Edit-2511 + Lightning (2025-12-17, 20B, Apache) | Strongest open editor: identity, multi-image, text edits | Pin | 12.8 GB at Q4; realistic at 16 GB+; streams on less, slowly | 4-step LoRA quality disputed; 8-step exists |
| Chroma1-HD (2025-08-08, 8.9B, Apache) | Apache replacement for Flux.1 Dev | Pin | Upstream: 6 GB; CFG, slow | — |
| HiDream-O1 Dev (2026-05-08, 8B, MIT) | One 8 GB file, generate + edit, long text | Pin | 28 steps; unmeasured | Noisy output on several backends (#1495, open) |
| Krea 2 Turbo (2026-06-18, 12B, Krea community: under $1M revenue, content filtering duty) | Aesthetics, 8 steps | Pin | 16 GB+ | Gated; dialog |

**Editing by tier:** ≤8 GB: Klein 4B, then Mage-Flow Edit Turbo after the bump. 8–12 GB: FLUX.3 Klein (dialog). 16 GB+: Qwen-Image-Edit-2511. Transparent/layered output: Qwen-Image-Layered (Apache, `--qwen-image-layers`), 16 GB+. No Z-Image-Edit has been released (the Tongyi-MAI org lists only Z-Image and Turbo).

**Utilities:**
- **Upscaler:** sd-cli's `-M upscale --upscale-model` works on the pin with Real-ESRGAN x4plus and anime6B `.pth` files; MoSR after the bump. No Python needed for images.
- **LoRA:** see item C. Supported for Z-Image, Qwen and FLUX.3 (FLUX.3 after the bump).
- **ControlNet:** SD 1.5 now; after the bump, SDXL Union (`xinsir/controlnet-union-sdxl-1.0`) and `alibaba-pai/Z-Image-Turbo-Fun-Controlnet-Union-2.1` (Apache; GGUF 3.57 GB). Suggest post-2.0, paired with the planned Depth Anything Small.
- **Face fixer:** ADetailer needs YOLOv8 detectors (AGPL, already excluded by our policy). Use an edit model instead.
- **Speed for many-step models:** `--cache-mode easycache`; upstream gives no numbers.

## 5. Excluded

| Model | Reason |
|---|---|
| Qwen-Image 2.1 / Turbo (2026-09-14) | Qwen Research Licence: no commercial use without a separate licence |
| FLUX.2 Klein 9B, FLUX.1 Kontext dev, FLUX.1 Dev/Fill/Mini | Non-commercial |
| Anima / Anima2 | CircleStone non-commercial licence |
| Ideogram 4 | `ideogram-4-non-commercial` |
| SeFi-Image 1B/2B/5B | CC-BY-NC, needs conversion scripts |
| Fibo 2.0, PiD | Bria / NVIDIA non-commercial terms (PiD per sd.cpp docs; Fibo not re-checked) |
| MiniMax-H3-Image, P-H3-Image | 33B transformer; territory and revenue limits (secondary source) |
| Lens, FLUX.2 dev, SenseNova U1.5, LLaDA-Image | Too heavy (20B/24B text encoders, 8B at 2048², 16 GB weights) |
| MiniT2I | Research model, 100 steps at 512² |
| Ovis-Image 7B, LongCat-Image | Apache but 50-step; ERNIE Turbo and MOSS cover text better. LongCat-Image-Edit is a fallback editor (Q4_K_M 3.87 GB) |
| SANA, Lumina 2, NewBie, Kandinsky 5, HiDream-I1, HunyuanImage 2.1/3.0, CogView4, Kolors, OmniGen2 | Not in sd.cpp (requests open since 2025); Python-only |
| Pony v7 | AuraFlow (unsupported) and a restrictive licence |
| NoobAI-XL, Illustrious XL | Run as SDXL, but licences (Fair AI Public 1.0-SD; openrail-m / other) need a read before one is picked as the anime entry |
| PhotoMaker, PuLID-Flux | Depend on InsightFace face models (non-commercial) |

## 6. Measure on real hardware first

1. Z-Image-Turbo Q3_K/Q4_0 on the GTX 1650 Ti: time, peak VRAM, and whether Klein's `Qwen3-4B-Q4_0.gguf` gives the same quality as the Instruct-2507 file upstream recommends.
2. Bug I1 on a 16 GB card: Flux.1 Dev Q8 with and without `--offload-to-cpu --max-vram -1` on the pin, then on master-1106.
3. Bump regression on the 1650 Ti (Vulkan): SD 1.5, SDXL, Klein 4B, Wan video; progress parsing; the #2295 short-prompt crash.
4. Klein 4B edit with `-r` on the pin at 4 GB, with `--vae-tiling`; watch for the grey-image failure.
5. FLUX.3 Klein Q4_K at 6–8 GB on Vulkan above 768².
6. Mage-Flow: whether the INT8 file runs on our Vulkan targets, or bf16 with `--type q8_0` is needed, and its load time.
7. Z-Image base Q4_K_M and HiDream-O1 Dev for the black/noisy-image bugs before listing them.
8. Qwen-Image-Edit-2511 Q4_K_M with the 4-step versus 8-step LoRA on 16 GB.
9. Text-encoder speed on CPU against GPU offload for the Qwen3-VL and Ministral encoders.

## 7. Sources

- sd.cpp repo, releases, docs: https://github.com/leejet/stable-diffusion.cpp · https://github.com/leejet/stable-diffusion.cpp/releases · `docs/models/{z_image,flux2,flux3,qwen_image_edit,qwen_image_2.1,ernie_image,mage_flow,iris,moss_image,krea2,chroma,kontext,esrgan,adetailer,lora,taesd}.md` · `docs/guides/{performance,backend,caching,edit,int8_convrot}.md` · `examples/common/common.cpp` at `c00a9e9` and `master`
- sd.cpp issues and discussions: #1026, #1220, #1253, #1290, #1495, #1818, #2192, #2219, #2295; PRs #1785, #1803, #2187, #2284
- https://github.com/leejet/stable-diffusion.cpp/wiki/How-to-Use-Z%E2%80%90Image-on-a-GPU-with-Only-4GB-VRAM
- Hugging Face: Tongyi-MAI/Z-Image-Turbo, Tongyi-MAI/Z-Image, leejet/Z-Image-Turbo-GGUF, unsloth/Z-Image-GGUF, Comfy-Org/z_image_turbo, unsloth/Qwen3-4B-GGUF, baidu/ERNIE-Image-Turbo, unsloth/ERNIE-Image-Turbo-GGUF, Comfy-Org/ERNIE-Image, unsloth/Ministral-3-3B-Instruct-2512-GGUF, black-forest-labs/flux-3-image-klein, leejet/flux-3-image-klein-GGUF, Qwen/Qwen3-VL-4B-Instruct-GGUF, black-forest-labs/FLUX.2-klein-4B and -9B, Comfy-Org/flux2-klein-4B, Comfy-Org/Mage-Flow, speridlabs/iris-3b, OpenMOSS-Team/MOSS-Image-Base, leejet/MOSS-Image-SFT-GGUF, unsloth/Qwen-Image-Edit-2511-GGUF, lightx2v/Qwen-Image-Edit-2511-Lightning, mradermacher/Qwen2.5-VL-7B-Instruct-GGUF, Qwen/Qwen-Image-2.1 (LICENSE), krea/Krea-2-Turbo, HiDream-ai/HiDream-O1-Image, lodestones/Chroma1-HD, silveroxides/Chroma1-HD-GGUF, circlestone-labs/Anima, ideogram-ai/ideogram-4-fp8, SeFi-Image, stabilityai/sdxl-turbo, TencentARC/flux-mini, alibaba-pai/Z-Image-Turbo-Fun-Controlnet-Union-2.1
- https://bfl.ai/blog/flux-3-image-klein · https://github.com/microsoft/Mage · https://krea.ai/krea-2-licensing
- Secondary: https://www.teamday.ai/blog/best-local-image-generation-models-2026 · https://groundy.com/articles/flux-3-klein-vs-qwen-image-2-1-which-open-weights-model-fits-an-8gb-gpu/ · https://braindetox.kr/en/posts/flux_3_image_klein_open_weights_2026.html

Repo files read: `d:\repos\VidTSX-STUDIO\src\local-image-engine\{model-registry,family-presets,types,sd-cli-runner}.ts`, `src\main\services\{sdcli-install,sdimage-preflight}.ts`, `src\shared\model-library\fit.ts`, `docs\local-image-models-implementation.md`, `docs\local-python-models-research.md`. No repo file was changed. Two upstream source files were saved for flag comparison in `C:\Users\hasan\AppData\Local\Temp\claude\6584d421fdfa4f2f\9e2f6a3b-45aa-419a-a0ad-d739e1e366a7\scratchpad\sdcpp-src`.
