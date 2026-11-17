<!--
Research report: Python runtime evolution, and the enhancement / vision / avatar models it opens.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Python runtime evolution + enhancement / vision / avatar models — research report (2026-11-17)

Research only; no repo files were touched. Where I could not verify something today, it is marked **(unverified)**.

## 0. Headline findings

1. **The shipped cu126 runtime very likely cannot run on RTX 50-series cards.** cu126 wheels carry no Blackwell (sm_120) kernels; users get "no kernel image is available". `chooseVariant()` in `d:\repos\VidTSX-STUDIO\src\main\services\ai-runtime\preflight.ts` sends every NVIDIA card with driver ≥ 525.60 and ≥ 4 GB to cu126. The install selftest probably passes anyway, because `is_available()` stays true. Not confirmed on hardware: no runtime is installed on this box.
2. **PyTorch 2.14 is the last release with cu126** (so the last for GTX 9xx/10xx). PyTorch 2.15 (2026-10-28) ships CUDA 13.2 / 13.4 only and needs Python ≥ 3.11. 2.14's default wheel is already CUDA 13.0, so a `cu130` variant can be built from the same lock today.
3. **Python 3.11 is ageing.** NumPy 2.5 dropped it, so our locks are frozen on numpy 2.4.x. SAM 3 requires 3.12+, AMD's Windows ROCm wheels are cp312 only, and ComfyUI portable is on 3.13.
4. **The breadth lever is family runners, not more per-model scripts.** Three generic runners (spandrel, transformers-vision, ONNX) turn most enhancement and vision models into catalogue data.
5. **No avatar or lip-sync model is clean, low-VRAM and wheel-only at once.** MuseTalk 1.5 (MIT, 4 GB) and LivePortrait (MIT) are closest; both need vendoring work.

## 1. Recommended runtime architecture

### Recommendation for V2.0: prebuilt base + prebuilt packs + family runners + a persistent worker

Keep the differentiator: nothing is resolved or compiled on the user's machine. Split the monolith in two.

- **Base**, one per GPU variant, changes about yearly: Python 3.11.15, torch 2.14.0, **torchvision 0.29.0** (re-add; spandrel requires it), torchaudio, numpy 2.4.x, onnxruntime. Variants: `cu130` (RTX 20 to 50), `cu126` (GTX 9xx/10xx only), `cpu`.
- **Models pack**, one zip for all variants, changes about monthly: pure-Python and abi3 wheels only, such as spandrel 0.4.2, opencv-python-headless, diffusers ≥ 0.41, accelerate, gguf, sentencepiece, transformers. Layered with `PYTHONPATH` ahead of site-packages. My estimate is 150–300 MB.
- **Why:** a new model family then costs users a small pack download, not 2.8 GB again. The pack is built and hosted once, not three times. A pack can also shadow a base package for a model with odd pins.
- **Wheelhouse on R2**, only when a compiled extension is truly wanted. Build it in GitHub Actions (MSVC + CUDA toolkit), hash it, and put it in a variant-specific pack.

App-side additions:

| Addition | Where | Why |
|---|---|---|
| `cu130` variant; choose by GPU generation; driver floor about 580 **(unverified; NVIDIA lists N/A for Windows)** | `ai-runtime/catalogue.ts`, `preflight.ts` | RTX 50 |
| Selftest runs a real CUDA op | `ai-runtime/selftest.ts`, runners | Catches arch mismatch at install |
| Pack install service (reuse the runtime install path) | `ai-runtime/` | Packs |
| Persistent worker: stdin loop with load / run / unload, idle timeout | `src/local-python-engine/` | See below |
| GPU lease arbiter across sd-cli, llama, whisper, Python | new main service | None exists today; only llm and embedding have unload calls |
| `video`, `audio`, `mask` input kinds (image only today, `registry.ts` line 33) | `python-models/registry.ts` | Every video model |
| Frame streaming helper (ffmpeg rawvideo pipes) | `resources/pipelines/common/` | Never hold a whole clip in RAM |
| Per-model licence dialog (already planned) | renderer | Second wave |
| Decision: may we mirror permissive weights whose upstream is Google Drive? | policy | RIFE, face-parsing weights |

### The step after (V2.x, "2027.01" line)

- Python 3.12 + torch 2.15+ / cu132 for Turing to Blackwell. `2026.12-cu126` stays frozen as the legacy line; that is the existing "two live" rule.
- ONNX runner on `onnxruntime-directml` for AMD and Intel GPUs. DirectML is in sustained engineering but still supported; the pip wheel's current version is **(unverified)**.
- A `mps` variant for the Mac build. PyTorch 2.15 needs macOS 15+.
- Then decide on ComfyUI as an engine pack (below).

### Runner-up: on-device `uv sync` from a hashed lock with a hardlinked cache

This is what Stability Matrix (since 2.15), the Invoke launcher and ComfyUI Desktop do. It gives per-model environments with torch stored once. I rank it second because their users' failures are the ones we avoid:
- Wrong torch index per GPU (a GTX 1070 Ti sm_61 warning in Stability Matrix 2.15.8; a ROCm wheel that does not exist for Windows).
- Invoke's standard fix is "`uv cache clean`, then Repair mode".
- Hardlinks silently become full copies when cache and environment sit on different volumes.
- Pinokio 8.3.1 (2026-11-02) had to repair certificates in every existing venv after a certificate exploit.

Switch to it only if we ever need more than two torch lines.

### The six options compared

| Option | Disk / download | Failure modes | Solo-dev work | Supply chain |
|---|---|---|---|---|
| 1. Bigger monolith | 2.8 GB again on every bump | Pin conflicts block models | Lowest | Best: one hashed zip |
| 2. Base + packs **(pick)** | Base once; small packs | Import shadowing mistakes | Medium: build script, pack service | Same as 1 |
| 3. uv per-model envs | Torch once if same volume | PyPI or index outage, proxies, partial installs | Medium, plus a support burden | Hashed lock, live third-party hosts |
| 4. Own wheelhouse | Small | Build breaks per torch × CUDA × Python | High per extension | We become the builder |
| 5. ComfyUI headless | Its own torch unless run on our base | Node breakage, node pip installs, local HTTP server | High to keep pinned | Custom nodes are arbitrary code |
| 6. Generic runners **(pick)** | None | A model needing custom code falls outside | Low | Unchanged |

**ComfyUI and GPL-3 (not legal advice):** as a separately downloaded program that we talk to over HTTP, it is arm's-length use and the app's FSL-1.1-MIT code is not affected. If we host the zip we must pass on the licence and source. Our runners must never import `comfy.*`, since FSL is not GPL-compatible. Custom nodes each carry their own licence.

### What other tools teach

| Tool (state today) | Copy | Avoid |
|---|---|---|
| Pinokio 8.3.7 (2026-11-05) | Disk-usage view, dedup ("Universal Disk Saver", 8.2; mechanism not verified) | Install-time conda/pip per app; 8.0.x shipped conda repair hotfixes |
| ComfyUI portable | A build per GPU class: cu130 + Python 3.13 default, a cu126 build for 10-series, separate AMD and Intel builds | Manager pip installs |
| Wan2GP v19.292 (2026-11-12) | Low-VRAM profiles; 4 GB claims | Manual conda; torch 2.10 cu130 for RTX 20–50 and a separate recipe for GTX 10xx; its licence appears to be non-commercial evaluation **(unverified, from a mirror)**, so do not embed it or mmgp |
| Jan, LM Studio, Lemonade | Per-backend runtime downloads, hot-swappable, auto-picked by hardware | — |
| Dione | — | Per-app scripts that install uv, conda and CUDA on the user's machine |

### GPU coverage

| Hardware | Route | Shippable? |
|---|---|---|
| GTX 9xx / 10xx | torch 2.14 + cu126, frozen | Yes |
| RTX 20 / 30 / 40 | cu130 now; cu132 later | Yes |
| RTX 50 | cu130 or newer only | Yes, once the variant exists |
| AMD RX 7000 / 9000 | AMD wheels: ROCm 7.2.1, torch 2.9, Python 3.12 only, Windows 11 only. PyTorch 2.15 has ROCm 10.0 wheels; Windows availability unverified | Experimental at best; needs the 3.12 line |
| AMD older, Intel Arc | ONNX + DirectML. Intel XPU wheels exist but are reported clearly slower on Windows than Linux | DirectML yes; XPU no |
| ZLUDA | — | No |
| Apple Silicon | torch MPS. MLX is a separate port per model | MPS yes, later |

### Worker model

Spawn-per-request costs 3–7 s of imports plus model load (13–17 s for TripoSR, per the stage logs). That is fine for clip jobs and unusable for click-to-segment or agents chaining calls. The persistent worker keeps one model loaded behind the same `runPythonModel` signature and unloads on idle or when the arbiter asks.

### Low-VRAM techniques worth building once

- **Tiling with tile size derived from free VRAM**, fp16, and chunked temporal windows with overlap.
- **A VRAM budget guard.** The stage 5 log shows Windows spilling into shared memory instead of raising OOM, so jobs silently run many times slower. Check `mem_get_info` before load and set a per-process memory fraction.
- **For diffusion models:** GGUF loading, group offload (the block-swap equivalent), fp8 layerwise casting, tiled VAE, text encoder on CPU. Group offload needs roughly twice the model size in system RAM.
- **Nunchaku Lite (diffusers, 2026-07-23):** INT4 on Turing/Ampere/Ada, NVFP4 on Blackwell only. Kernels download from the Hub on first use, which breaks the offline rule unless we pre-fetch them. Windows builds are not confirmed.
- **Skip `torch.compile` on Windows.** It needs MSVC plus triton-windows.

## 2. Ranked waves

**First wave (V2.0): permissive, ungated, small, wheel-only on torch 2.14**

1. Video background removal: BiRefNet per frame on the GPU.
2. Upscaling via the spandrel runner: Real-ESRGAN family and any permissive OpenModelDB model.
3. Face restore: GFPGAN v1.4 through spandrel, with a permissive face detector.
4. Depth: Depth Anything 3 (Small, Base, Mono-Large are Apache).
5. Click-to-mask and tracking: SAM 2.1 and EdgeTAM (needs the persistent worker).
6. Frame interpolation: RIFE 4.25/4.26 (needs the weights-mirror decision).
7. Object erase on stills: LaMa (same spandrel runner).
8. Captioning, tagging, OCR: Florence-2.

**Second wave**

- MuseTalk 1.5 lip-sync, with its mmpose stack replaced by an ONNX pose model.
- LivePortrait with a detector that is not InsightFace.
- SeedVR2 (the 1.4B distilled model or 3B GGUF) as the quality upscaler.
- Video Depth Anything Small or DA3-Streaming.
- Video object removal as SAM 2 mask + Wan VACE on sd-cli, with no new Python model.
- Pose via RTMPose / DWPose ONNX.
- IC-Light relighting for stills.
- EchoMimicV3 on the rented 16–24 GB box.
- SAM 3.1 only if gating is solved.

## 3. Candidate table

| Model | For a video creator | Released | Licence | Weights | VRAM / CPU | Fit with torch 2.14, numpy 2, cp311 |
|---|---|---|---|---|---|---|
| BiRefNet | Cutouts on clips | 2024, variants since | MIT | 0.2–1 GB (est.) | about 2–4 GB fp16 (est.); CPU slow | Vendor the torch code; no new deps |
| Real-ESRGAN via spandrel 0.4.2 | Image and frame upscale | — | MIT loader, BSD-3 weights | 5–64 MB | ≤ 4 GB tiled; CPU ok | Needs torchvision |
| GFPGAN v1.4 | Fix faces after upscale or lip-sync | 2022 | Apache-2.0 | about 350 MB | < 4 GB | In spandrel's main package; needs a detector |
| LaMa | Erase objects in stills | 2021 | Apache-2.0 | about 200 MB | CPU ok | In spandrel |
| Depth Anything 3 | Parallax, focus, fog | 2025-11; 0.1.1 2026-03 | Apache for Small / Base / Mono-L / Metric-L; the rest CC-BY-NC | 0.08–0.35 B params | Small models: 4 GB (est.); streaming < 12 GB | Package wants xformers; vendor without it |
| Video Depth Anything Small | Flicker-free depth | 2025 | Apache (Small only) | about 100 MB | 4 GB (est.) | Fits |
| SAM 2.1 | Click, track, rotoscope | 2024 | Apache-2.0, ungated | 39–224 M params | Tiny/small on 4 GB (est.) | In transformers |
| EdgeTAM | Same, lighter | 2025 | Apache-2.0 | small | CPU-capable | In transformers |
| RIFE 4.25 / 4.26 | Slow motion, fps conversion | 2024–25 | MIT | tens of MB | ≤ 4 GB | Fits; weights are on Google Drive upstream |
| Florence-2 | Tag assets, OCR, grounding | 2024 | MIT | 0.5 / 1.5 GB | CPU-capable | Fits |
| MuseTalk 1.5 | Re-dub an existing video | 2025-03-28 | MIT code and model | about 1–2 GB (est.) | 4 GB tested (8 s clip in 5 min, fp16) | Upstream pins torch 2.0.1 + mmcv/mmdet/mmpose; needs vendoring; 256 px face |
| LivePortrait | Animate a portrait | 2024 | MIT, but bundled InsightFace weights are non-commercial | about 0.5 GB | about 6 GB | Detector swap needed; MediaPipe's last release found (0.10.21) pins numpy < 2 |
| LatentSync 1.5 / 1.6 | Better lip-sync | 2025 | Apache code; HF card says openrail++ | — | 8 GB / 18 GB | Dependencies not checked |
| EchoMimicV3 | Audio-driven half body | 2025 | Apache-2.0 | 1.3 B params | 12 GB official | Not measured |
| InfiniteTalk | Long talking video | 2025 | Apache-2.0 | 14B-class with GGUF | no exact figure found | ComfyUI / Wan2GP route |
| LongCat-Video-Avatar 1.6 | Ten-minute avatars | 2026-11-15 | MIT | 13.6 B base | Two-GPU examples; int8 option | Too heavy |
| SeedVR2-1.4B (community distil) | One-step image upscale | 2026-07 | Apache-2.0 | 2.69 GB + 0.47 GB VAE | VRAM not published | ComfyUI node today; video untested |
| ReCaVSR | One-step 4× video | ComfyUI port 2026-11-10 | not stated | 6.3–10.6 GB | 8–12 GB on small clips; 21 GB at 4K | Wants Triton for speed |
| FlashVSR 1.1 | Streaming video upscale | 2025-11 | Apache-2.0 code | — | not stated | Requires compiling Block-Sparse-Attention |
| SAM 3.1 | Text-prompted tracking | 2026-03-27 | SAM License, **gated** | 848 M params | figures conflict | README requires Python 3.12+ |
| VOID (Netflix) | Remove objects and their effects | 2026-04 | Apache-2.0 | CogVideoX-5B based | 40 GB+ | Too heavy |

## 4. Excluded

| Model | Reason |
|---|---|
| MatAnyone 1 / 2, ProPainter, CodeFormer | NTU S-Lab licence, non-commercial |
| GIMM-VFI | Tagged S-Lab licence on Hugging Face |
| RobustVideoMatting | GPL-3 |
| Wav2Lip | Non-commercial (training-data terms) |
| EffectErase | CC-BY-NC |
| Depth Anything 3 Large / Giant / Nested, Video Depth Anything Large | CC-BY-NC |
| SAM 3 / 3.1 for now | Gated download; a licence dialog alone does not fix it |
| LatentSync 1.6, MOVA, VOID, LongCat-Avatar | 18–48 GB or 13.6 B parameters |
| Wan2GP / mmgp as an embedded engine | Licence unclear and likely non-commercial |
| Motion capture built on the SMPL body model | SMPL is non-commercial and registration-gated (from memory) |
| Sonic, HunyuanVideo-Avatar | Licences not re-checked today; I recall both as restrictive |
| Video stabilisation, style transfer | Not Python-lane work: classic ffmpeg, and the sd-cli edit models |

## 5. Risks and what to measure first

1. On a real RTX 50 card, run the cu126 stack and print `torch.cuda.get_arch_list()`. Then confirm cu130 and its driver floor.
2. cu130 base size, and whether onnxruntime's GPU provider works against cu130 libraries.
3. Pack layering: shadowing, `importlib.metadata`, path length (the deepest path is already 126 characters).
4. On the 4 GB box: BiRefNet fps at 1080p, Real-ESRGAN tile speed, RIFE at 1080p, DA3-Small, SAM 2.1-tiny interactive latency in the persistent worker.
5. Shared-memory spill detection and the budget guard.
6. MuseTalk without mmpose: lip quality after the swap, then with GFPGAN.
7. Hand-off between a loaded llama model and a Python job.
8. Mac: unsigned Python spawned from a hardened-runtime app.

## 6. Corrections to the September docs

1. **cu126 does not cover all NVIDIA cards.** RTX 50 needs cu130+, and torch 2.14 is the last cu126 release. The "next stack simply bumps torch" assumption fails for Pascal.
2. **GFPGAN is not blocked on basicsr.** GFPGAN and RestoreFormer are in spandrel's main package; CodeFormer is in the extra package.
3. **The proposed 2026.10 bump omitted torchvision**, which spandrel requires.
4. **SAM 3's real blockers are gating and Python 3.12**, not just the licence. SAM 3.1 has superseded it. Plan on SAM 2.1 and EdgeTAM.
5. **Depth: use Depth Anything 3.** Four Apache models, against V2's single Small.
6. **"SeedVR2 needs 18 GB+" is outdated.** GGUF and block swap are reported on a 6 GB card (slow), and a 1.4B Apache distil exists.
7. **LivePortrait "swap to MediaPipe" conflicts with numpy 2** (MediaPipe 0.10.21 pins numpy < 2; newer releases unverified). Use another permissive detector.
8. **"Qwen3-VL on the llama engine, no Python" is unproven.** node-llama-cpp 3.18.1 in the repo has no `mmproj` or `mtmd` strings in its dist. Upstream llama.cpp does support it.
9. **Talking heads have more than one path.** MuseTalk 1.5 (MIT, 4 GB) was missed.
10. **Image editing (§4.5) is answered.** stable-diffusion.cpp lists FLUX.2 klein (2026-01-18), the Qwen Image Edit series, Kontext and Qwen-Image-2.1, so it stays in the sd-cli lane.
11. **RIFE weights are on Google Drive**, which the "original-host direct URL" rule cannot serve.
12. **Pinokio is at 8.3.7**, not 8.0.40.

## 7. Sources

PyTorch and GPUs
- https://dev-discuss.pytorch.org/t/notice-cuda-12-6-wheels-will-no-longer-be-published-from-pytorch-2-15-drops-maxwell-pascal-volta/3432
- https://pytorch.org/blog/pytorch-2-14-release-blog/
- https://pytorch.org/blog/pytorch-2-15-release-blog/
- https://discuss.pytorch.org/t/nvidia-geforce-rtx-5090-with-cuda-capability-sm-120-is-not-compatible-with-the-current-pytorch-installation/216518
- https://docs.nvidia.com/cuda/archive/13.2.2/cuda-toolkit-release-notes/index.html
- https://rocm.docs.amd.com/projects/radeon-ryzen/en/latest/docs/compatibility/compatibilityrad/windows/windows_compatibility.html
- https://docs.pytorch.org/docs/stable/notes/get_start_xpu.html
- https://github.com/microsoft/WindowsML
- https://numpy.org/doc/2.5/release/2.5.0-notes.html
- https://github.com/woct0rdho/triton-windows

Tools
- https://github.com/pinokiocomputer/pinokio/releases
- https://docs.comfy.org/installation/comfyui_portable_windows
- https://github.com/deepbeepmeep/Wan2GP
- https://newreleases.io/project/github/LykosAI/StabilityMatrix/release/v2.15.0
- https://github.com/LykosAI/StabilityMatrix/issues/1648
- https://github.com/Invoke-AI/launcher/
- https://jan.ai/docs/llama-cpp
- https://phoronix.com/news/amd-lemonade-10.7-released
- https://getdione-app.pages.dev/developer-guide/creating-a-dione-script
- https://docs.astral.sh/uv/concepts/cache
- https://huggingface.co/blog/nunchaku-diffusers
- https://github.com/leejet/stable-diffusion.cpp/blob/master/README.md
- https://github.com/ggml-org/llama.cpp/blob/master/docs/multimodal.md

Models
- https://github.com/chaiNNer-org/spandrel
- https://pypi.org/project/depth-anything-3/
- https://github.com/DepthAnything/Video-Depth-Anything
- https://cdn.jsdelivr.net/gh/facebookresearch/sam3@main/README.md
- https://huggingface.co/facebook/sam3.1/discussions/29
- https://huggingface.co/docs/transformers/model_doc/edgetam_video
- https://github.com/TMElyralab/MuseTalk
- https://github.com/bytedance/LatentSync
- https://www.creativeainews.com/articles/open-source-lip-sync-licenses-commercial-use-2026/
- https://news.creeta.com/en/open-source-lip-sync-models-2026/
- https://github.com/KlingAIResearch/LivePortrait/issues/193
- https://github.com/cansik/mediapipe-numpy2
- https://github.com/antgroup/echomimic_v3
- https://github.com/MeiGen-AI/InfiniteTalk
- https://xiaohu.ai/en/article/longcat-video-avatar-1-6/
- https://comfyui-wiki.com/en/news/2026-07-29-seedvr2-1-4b-distilled-upscaler
- https://github.com/numz/ComfyUI-SeedVR2_VideoUpscaler
- https://comfyui-wiki.com/en/news/2026-11-14-recavsr-comfyui
- https://github.com/OpenImagingLab/FlashVSR
- https://huggingface.co/netflix/void-model
- https://github.com/pq-yang/MatAnyone2
- https://huggingface.co/Kijai/GIMM-VFI_safetensors
- https://huggingface.co/Bash2X/RIFE-Models

Repo files read
- `d:\repos\VidTSX-STUDIO\docs\local-python-runtime-plan.md`
- `d:\repos\VidTSX-STUDIO\docs\ai-runtime-implementation-plan.md`
- `d:\repos\VidTSX-STUDIO\docs\local-python-models-research.md`
- `d:\repos\VidTSX-STUDIO\scripts\ai-runtime\README.md`, `requirements.in`, `requirements.cu126.lock`
- `d:\repos\VidTSX-STUDIO\src\main\services\ai-runtime\catalogue.ts`, `preflight.ts`, `gpu.ts`
- `d:\repos\VidTSX-STUDIO\src\main\services\python-models\registry.ts`
- `d:\repos\VidTSX-STUDIO\src\local-python-engine\python-engine.ts`, `python-runner.ts`
