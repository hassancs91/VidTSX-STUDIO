<!--
Research report: Local 3D generation models.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Local 3D models for V2.0 — research report (2026-11-17)

**Bottom line.** Three additions are low-risk before V2.0: TRELLIS.2 through `trellis.cpp` (binary lane, no Python), MoGe-2 relief meshes (ONNX, no stack change) and TripoSG (pure-Python stack bump). Splats, Hunyuan shape and part generation can follow. Texturing an existing mesh, rigging and video-to-splat each need a rule change. The main unknown is TRELLIS.2 VRAM and time below 16 GB, which no source states.

Two findings change the earlier picture:
- **nvdiffrast is still non-commercial** (NVIDIA Source Code License, "1-Way Commercial"). Pipelines that need it are out whatever wheels exist: official TRELLIS / TRELLIS.2 Python, InstantMesh.
- **Our torch 2.14 pin is ahead of the community wheels.** The main Windows cp311 index (PozzettiAndrea/cuda-wheels) stops at torch 2.11–2.13 for cu126. Any compiled extension on 2.14 is one we build, except spconv (PyPI) and flash-attn (mjun0812).

## 1. Ranked shortlist

**Ship for V2.0**
1. **TRELLIS.2-4B via trellis.cpp v0.8.1**: the only route to textured PBR GLBs with nothing to compile. The binary is now MIT, has q4/q8 weight sets and a Vulkan build for AMD/Intel.
2. **MoGe-2 (ONNX) "photo → 3D relief"**: MIT, 0.14–1.3 GB, runs on the onnxruntime we already ship, CPU-capable. It covers the parallax job and can be tested on the 4 GB box.
3. **TripoSG**: MIT geometry upgrade over TripoSR. It needs only pure-Python packages once two non-commercial upstream pieces are patched out. No texture.
4. **Low-poly export (not AI)**: `fast-simplification` (MIT, cp311 wheel) as a "reduce faces" option on every mesh.

**Ship right after**
5. **TripoSplat + a Spark viewer**: MIT, pure torch, about 10 GB VRAM. Needs torchvision and a new splat artifact kind.
6. **Hunyuan3D-2mini / 2.0 Turbo, shape only**: pure torch, 3–6 GB. Blocked only by the Tencent territory licence and the unbuilt licence dialog.
7. **PartCrafter**: MIT, same stack as TripoSG, gives separate part meshes for exploded-view animation.
8. **Pixal3D on the same trellis.cpp binary**: better image fidelity than TRELLIS.2, but 16 GB+ cards only.
9. **Idol**: Apache-2.0 splats at 7.2 GB peak. Three weeks old, so wait one release.
10. **Hi3DGen**: MIT detailed geometry. It would be the first model needing compiled wheels (spconv, flash-attn), both available.

**Needs a decision**
11. **Texturing an existing mesh** (Hunyuan3D-Paint): we would have to compile `custom_rasterizer` for torch 2.14 and accept the Tencent licence.
12. **Auto-rigging** (UniRig 8 GB, SkinTokens 14 GB): needs bpy (GPL-3, 326 MB), two wheels we must compile, and an animation source.
13. **Video → splat** (Brush binary plus camera poses): a new binary lane and a pose step.
14. **DINOv3 notice**: TRELLIS.2, Pixal3D, TripoSplat and Idol all depend on DINOv3 weights under Meta's custom licence. Commercial use is not excluded, but there are military/ITAR restrictions and a "Built with DINOv3" notice. This breaks the strict "MIT/Apache only" rule for pick 1.

## 2. Candidate table

"Wheels" means Windows cp311 for torch 2.14 / cu126.

| Model (released) | Job and quality vs TripoSR | Licence | Download | VRAM and time | Compiled deps and wheels | Fits pins? | Mac |
|---|---|---|---|---|---|---|---|
| **TRELLIS.2-4B via trellis.cpp** (model 2025-12-16, binary v0.8.1 2026-09-25) | Image → UV-textured PBR GLB. Far above TripoSR; closed models still better (Comfy blog) | MIT binary, MIT weights, DINOv3 ViT-L encoder | Binary 14 MB Vulkan, 642 MB cuda12, 715 MB cuda. Weights: q4 512-only 4.2 GB, q4 full 6.6 GB, q8 about 9.5 GB, f16 about 16.5 GB | 1024 fits 16 GB. 512 on 6–8 GB unmeasured. RTX 5060 Ti 3:16–7:23 at 1024. CPU "very slow" | None | No Python | Metal; M5 512 in 9:21 |
| **Pixal3D via trellis.cpp** (2026-05, port 2026-09-24) | Pixel-aligned image → PBR GLB | MIT + DINOv3 | +11.0 GB (f16 only) | Texture stage may OOM at 16 GB; RTX 4090 about 3 min | None (the Python route needs `natten`, sdist only) | No Python | Metal |
| **TripoSG** (2025-03) | Image → geometry only; sharper than TripoSR, no colour | MIT / MIT | 7.95 GB | ≥ 8 GB; one report of 7.4 GB and 75 s on a 3060 Ti | `diso` is CC BY-NC: drop it, the skimage fallback works (Modly ships a stub). pymeshlab (GPL-3) → fast-simplification. Upstream BRIA RMBG-1.4 (BRIA licence) → our rembg | + diffusers, jaxtyping, typeguard, maybe peft | Yes, with fallback |
| **MoGe-2 ONNX** (2025-06; MoGe-3 2026-08) | Photo → metric point map → relief GLB. Not a full object | MIT (the two smaller ONNX repos carry no licence tag) | 0.14 / 0.42 / 1.32 GB | CPU-capable; 60 ms on a 3090 (ViT-L); CPU 1–5 s est. | None | Yes, no change | Yes |
| **TripoSplat** (2026-05-31) | Image → up to 262k Gaussians (.ply / .splat) | MIT; bundles DINOv3 ViT-H and FLUX.2 VAE (Apache) | 4.46 GB | About 10 GB (Modly) | None, but needs torchvision (`deform_conv2d`) | + torchvision | Claimed |
| **Idol** (2026-10-28) | Image → 32k–1M Gaussians; beats TripoSplat on its own benchmark | Apache-2.0; encoders gated upstream, ungated copies exist | 3.13 GB + about 1.9 GB encoders | 7.2 GB peak; 46 s on RTX 3080 | None (flash-attn optional) | + diffusers, accelerate, tensordict, plyfile, torchvision | MPS, 4–18 min |
| **Hunyuan3D-2mini / 2.0 shape** (2025-01 to 03) | Image → geometry; above TripoSR | Tencent Community: void in EU, UK, South Korea (outputs too); 1M MAU clause | 4.25 GB / 5.36 GB | 6 GB (2.0); about 3 GB with offload | None for shape | + diffusers | Supported |
| **Hunyuan3D-Paint 2.0 / 2.1** | Texture or re-texture a mesh | Same Tencent licence | About 9.5 GB / 6.9 GB | 16 GB total (2.0); 21 GB (2.1); ≥ 6 GB with offload | `custom_rasterizer`: community wheels to cu126 / torch 2.13, none for 2.14. 2.1 also pins bpy 4.0, basicsr, cupy | Own wheels | — |
| **PartCrafter** (2025-07) | Image → separate part meshes | MIT / MIT | 3.97 GB | ≥ 8 GB | None | TripoSG set | Unverified |
| **Hi3DGen** (2025-03) | Image → normal map → detailed geometry | MIT; StableNormal Apache | 2.65 + 2.63 GB | Undocumented (8–12 GB est.) | `spconv-cu126` 2.3.8 has a cp311 Windows wheel on PyPI; flash-attn 2.8.3 for cu126 / torch 2.14 exists (mjun0812) | Yes, cu126 only | No |
| **UniRig** (2025-04) / **SkinTokens** (2026-02) | Mesh → skeleton + skin weights | MIT / MIT | About 5.8 GB / 1.62 GB | 8 GB / 14 GB | bpy (GPL-3; cp311 wheels end at 4.5 LTS and 5.0), torch-scatter and torch-cluster (wheels end at torch 2.13), spconv, flash-attn. Windows unsupported upstream | Own wheels + GPL part | — |
| **Brush v0.3.0** (2025-09-14) | Posed photos → trained 3DGS on any GPU | Apache-2.0 | 159 MB | Any GPU | Standalone binary; needs COLMAP or nerfstudio poses | Binary lane | Yes |

**How packagers ship these on Windows**
- **Modly** (8.7k stars): a pip venv per extension; TripoSG with prebuilt diso; TRELLIS.2 GGUF with cuda-wheels; TripoSplat converted to a vertex-colour mesh.
- **Pinokio**: TRELLIS.2 on Python 3.12 / torch 2.8 / cu128 wheels.
- **StableProjectorz**: TRELLIS.2 on Python 3.11 / torch 2.8 / cu128.
- **Hunyuan3D-2-WinPortable**: compiles the rasterizer on the user's machine (needs VS Build Tools and the CUDA toolkit).
- **AssetFurnace**: Pixal3D through trellis.cpp, SkinTokens plus Blender for rigging.

All of them either pip-install at setup or sit on torch ≤ 2.10.

## 3. What the runtime needs per tier

Effort figures are my estimates.

| Tier | Add | Effort | Risk |
|---|---|---|---|
| V2.0, TRELLIS.2 | New downloadable-binary runtime (the July plan's "Tier A"), CLI runner, three GGUF sets as catalogue entries, texture / resolution / faces options, a DINOv3 notice. Output uses `EXT_texture_webp`; check `GlbViewer` and Remotion load it | 2–3 sessions | VRAM floor unknown; single maintainer; cannot be tested on the 4 GB box |
| V2.0, MoGe-2 | One runner on onnxruntime; rebuild the focal/shift recovery in numpy (the ONNX graph is the raw forward pass); write a textured relief GLB with trimesh | 1 session | Low |
| V2.0, TripoSG | Stack `2026.11.x`: + diffusers, jaxtyping, typeguard, fast-simplification (all pure or cp311 wheels). Vendored runner with diso, BRIA and pymeshlab removed | 1–2 sessions + a T4 test | diffusers against transformers 5.16; 6 GB behaviour |
| After, splats | + torchvision (official wheel); `splat` artifact kind; Spark 2.4.0 (MIT, three ≥ 0.180, app has 0.183.2; reads PLY, SPZ, SPLAT, KSPLAT, SOG). Idol adds tensordict, plyfile, accelerate | 3–4 sessions | Spark sorts in a worker, so Remotion frames may not be deterministic |
| After, Hunyuan shape | No new packages; the per-model licence dialog; a territory decision | 1–2 sessions | Legal |
| After, Hi3DGen | spconv-cu126 + flash-attn in the cu126 variant only | 1–2 sessions | First compiled wheels; the CPU variant cannot run it |
| Decision, own wheels | A CI job (Windows, MSVC, CUDA 12.6 toolkit) modelled on cuda-wheels (MIT recipes): `custom_rasterizer`, torch-scatter, torch-cluster. Rebuild on every torch bump. This ends the "build box needs no compiler" rule | 2–4 sessions, then recurring | ABI breaks per torch minor |
| Decision, rigging | The wheels above + bpy 4.5 LTS (326 MB, GPL-3) + open3d; skinned-GLB playback; an animation library | 5+ sessions | Licence, size, scope |
| Decision, video → splat | Brush binary + a pose step (COLMAP, or DA3-Base / MapAnything-Apache) | 4+ sessions | Scope |

- **No second torch line.** Staying on 2.14 and building the few wheels we need is cheaper than a second 2.6 GB stack. The alternative is pinning the next stack to torch 2.11, which every community cu126 wheel covers.
- **App type changes.** `inputs` in `d:\repos\VidTSX-STUDIO\src\main\services\python-models\registry.ts` is image-only; texturing, rigging and low-poly need a mesh input. `Quality = '256' | '512'` in `d:\repos\VidTSX-STUDIO\src\features\threed-studio\types.ts` is TripoSR-specific.
- **Text → 3D.** Chain the existing sd-cli image step into any image → 3D model. No native text model is worth shipping.

## 4. Excluded

| Model | Reason |
|---|---|
| Stable Fast 3D, SPAR3D | Gated on Hugging Face; Stability Community licence with a revenue cap |
| SAM 3D Objects / Body | Manually gated, SAM licence, 32 GB VRAM, Linux only |
| Hunyuan3D 2.5 / 3.x / Buffalo | No open weights; the 2.5 endpoint shut down 2026-10-20 |
| Hunyuan3D-2.1 full, Omni, Part | 29 GB official for 2.1; Tencent territory licence; heavy pins |
| TRELLIS v1 and official TRELLIS.2 Python, InstantMesh | nvdiffrast (non-commercial) |
| MV-Adapter texturing | Requires CV-CUDA; Windows status unverified |
| ComfyUI-native TRELLIS.2 / Pixal3D / SplatToMesh code | GPL-3; cannot be vendored. Modly's "MIT" SplatToMesh is a port of it |
| Direct3D-S2 | torchsparse must be compiled; 24 GB at 1024 |
| Step1X-3D | pytorch3d + kaolin + custom_rasterizer (kaolin wheels stop at torch 2.8) |
| UltraShape | cubvh + pytorch3d + torch-cluster |
| Hi3D v1.0 (2026-10-23) | Linux only, no flash-attn fallback, custom licence with a 200k MAU threshold |
| Sparc3D, TripoSF, Cube 3D | No licence or weights; VAE only; 16–24 GB |
| HY-Motion 1.0 | 24–26 GB VRAM |
| Puppeteer | torch 2.1 / cu118, pytorch3d, bpy |
| HY-World 2.0, HunyuanWorld | 175 GB; Tencent territory licence |
| VGGT, DA3 Large/Giant, Apple SHARP | Non-commercial or gated |
| MIDI-3D textured scenes | About 30 GB VRAM |

## 5. Measure before committing

1. **trellis.cpp** q4 and q8 at 512 and 1024 on the T4 and on 6 GB and 8 GB cards: peak VRAM, wall-clock, CPU fallback, the Vulkan build, driver floor per zip. The source frees models per stage, which is encouraging but is not a number.
2. **TRELLIS.2 output in the app**: WebP textures in `GlbViewer` and in a Remotion render; whether 150k faces is acceptable in a composition.
3. **TripoSG**: peak on 8 GB, behaviour on 6 GB with offload, CPU time, marching-cubes quality without diso, diffusers on our pins.
4. **MoGe-2 ONNX** on CPU: seconds per image for the three sizes; edge tearing in the relief mesh.
5. **Splats**: TripoSplat and Idol on 8 GB; Spark inside a Remotion render.
6. **Stack growth**: zip size and deepest path after adding diffusers and torchvision (budget is 126 characters today).
7. **One trial wheel build** of `custom_rasterizer` for torch 2.14 / cu126 before promising texturing.

## 6. Corrections to the July / September docs

- `docs/local-3d-models-research.md` §1.1: trellis.cpp **has a licence now** (MIT, added in v0.6.0, 2026-08-19). It is at v0.8.1 with 403 stars, q4/q8 sets since v0.5.4, a cuda12 build for Pascal/Volta, Metal, and Pixal3D support. Zip sizes changed (Vulkan 14 MB, CUDA 715 MB).
- Same doc §2: TRELLIS.2 is **not cleanly MIT end to end**. It needs DINOv3, and the official Python pipeline needs nvdiffrast. Only the trellis.cpp route avoids nvdiffrast.
- The `license: other` tag on `ilintar/trellis2-gguf` is still there and is explained by the DINOv3 file.
- TripoSG is listed as a clean MIT entry, but upstream requires `diso` (CC BY-NC) and BRIA RMBG-1.4. Both must be replaced.
- `docs/local-python-models-research.md` §2.2: "Hunyuan3D-2.1 ≥ 3 GB geometry / ≥ 6 GB texture" are WinPortable + mmgp figures (24 GB RAM), and the 6 GB one is for the **2.0** paint model. Official 2.1 remains 10 / 21 / 29 GB.
- Same section: TripoSplat's blocker is no longer only "no splat viewer". Spark is MIT and compatible with our three version. It also needs about 10 GB VRAM, torchvision and DINOv3.
- `docs/local-python-runtime-plan.md` §11 Q1 ("community TRELLIS wheels target 3.11") is true only for torch ≤ 2.13. Python 3.11 is also ageing: numpy 2.5 requires ≥ 3.12 and bpy ≥ 5.1 is cp313-only.
- The Hunyuan line did not move: 2.1 (2025-06-13) is still the newest open shape model.
- New since September: Idol, Hi3D v1.0, Pixal3D multi-view code, SkinTokens weights, MoGe-3, trellis.cpp v0.8.

## 7. Sources

- trellis.cpp: https://github.com/pwilkin/trellis.cpp · https://github.com/pwilkin/trellis.cpp/releases · https://huggingface.co/ilintar/trellis2-gguf · https://huggingface.co/vegax87/Pixal3D
- TRELLIS.2 / Pixal3D: https://github.com/microsoft/TRELLIS.2 · https://huggingface.co/TencentARC/Pixal3D · https://blog.comfy.org/p/trellis2-and-pixal3d-are-now-native
- TripoSG / PartCrafter: https://github.com/VAST-AI-Research/TripoSG · https://huggingface.co/VAST-AI/TripoSG · https://pypi.org/project/diso/ · https://github.com/wgsxm/PartCrafter
- MoGe: https://github.com/microsoft/MoGe · https://huggingface.co/Ruicheng/moge-2-vitl-normal-onnx
- Splats: https://github.com/VAST-AI-Research/TripoSplat · https://huggingface.co/VAST-AI/TripoSplat · https://huggingface.co/speridlabs/idol · https://github.com/speridlabs/idol-sdk · https://github.com/sparkjsdev/spark · https://docs.comfy.org/tutorials/3d/triposplat · https://github.com/ArthurBrussee/brush
- Hunyuan: https://github.com/Tencent-Hunyuan/Hunyuan3D-2 · https://raw.githubusercontent.com/Tencent-Hunyuan/Hunyuan3D-2/main/LICENSE · https://github.com/Tencent-Hunyuan/Hunyuan3D-2.1 · https://github.com/YanWenKun/Hunyuan3D-2-WinPortable
- Rigging / motion: https://github.com/VAST-AI-Research/UniRig · https://github.com/VAST-AI-Research/SkinTokens · https://github.com/Seed3D/Puppeteer · https://github.com/Tencent-Hunyuan/HY-Motion-1.0 · https://pypi.org/project/bpy/
- Wheels: https://pozzettiandrea.github.io/cuda-wheels/ · https://github.com/mjun0812/flash-attention-prebuild-wheels · https://pypi.org/project/spconv-cu126/ · https://data.pyg.org/whl/ · https://nvidia-kaolin.s3.us-east-2.amazonaws.com/index.html · https://github.com/NVlabs/nvdiffrast
- Packagers: https://github.com/lightningpixel/modly · https://github.com/lightningpixel/modly-triposplat-extension · https://github.com/Bingeljell/image-to-3dlab · https://github.com/IgorAherne/TRELLIS.2-stableprojectorz · https://github.com/visualbruno/ComfyUI-Trellis2 · https://pinokio.co/?tag=3d
- Others: https://github.com/Stable-X/Stable3DGen · https://github.com/DreamTechAI/Direct3D-S2 · https://github.com/stepfun-ai/Step1X-3D · https://github.com/hi3d-official/Hi3Dv1.0 · https://github.com/huanngzh/MV-Adapter · https://huggingface.co/tencent/HY-World-2.0 · https://ai.meta.com/resources/models-and-libraries/dinov3-license/ · https://app.cinevva.com/guides/ai-3d-model-generation-timeline-2026

Licence, gating and size figures were read today from the Hugging Face, GitHub and PyPI APIs.
