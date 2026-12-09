<!--
Research report: 3D Studio page: audit and upgrade proposal.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# 3D Studio for V2.0: audit, research and proposal

Scope note: the audit is from reading the code, not from running the app. Web findings are dated 2026-11-17; where a source was third-party or thin, I say so.

## 1. Audit

### What a user can do today
- **Input:** one image, by drop, file picker, or "From Image Studio". No asset-library picker, no multi-image, no text, no importing an existing model.
- **Settings:** quality 256³ / 512³ (capped by VRAM), remove background, force CPU, seed. The runner also accepts `foregroundRatio`, `threshold` and `chunkSize`; none are in the UI.
- **Model:** TripoSR only, and hard-coded. `MODEL_ID = 'triposr'` in `sd3d-handlers.ts`; "TripoSR", "1.7 GB" and `Quality = '256' | '512'` are written into the screen, lightbox, stage labels and types. There is no model picker on the page.
- **Jobs:** one at a time, shown in the panel footer. No queue or job cards.
- **Output:** a vertex-coloured GLB (no texture; `tsr/bake_texture.py` is vendored but unused), a 320² preview PNG, the cut-out input, `request.json`.
- **Viewer** (`src/shared/components/GlbViewer.tsx`): orbit, wireframe toggle, three backgrounds. No lighting choice, no shadows, no auto-rotate control (the prop exists, nothing sets it), no screenshot, no animation playback.
- **Actions:** Save to asset library, Save As (.glb only), Open folder, Regenerate, New seed, Delete.
- **Gallery:** flat grid. No folders, multi-select, bulk delete, rename or search.

### After the GLB exists

| Destination | Today |
|---|---|
| Asset library | Only by clicking "Save to asset library" (copies GLB + preview to `generated/3d`). Tile shows the preview; details panel shows the live viewer. |
| TSX Creator assistant | Possible but hidden. The builder has `library_search` / `library_use` and `@vidtsx/three-assets` (`useModel`, `useModelAnimation`, `FileEnvironment`), and the job request accepts `assets: [{ path }]`. No button in 3D Studio, and the Creator panel only attaches reference images. |
| Studio timeline | No model clip kind. Only through an AI-built shot (the shot contract allows GLB and a transparent 3D canvas). |
| Templates | Control types are text, textarea, number, color, select, boolean, image, audio. No model control; `templates-plan.md` parks three.js templates "until a 3D template is verified end to end". |
| Agents / Flows | Nothing. `generate_3d` is declared as a `toolId` in the catalogue but never registered, and `ARTIFACT_KINDS` has no `model3d`. |
| Image / Video Studio | No way back: no still from a model, no "animate this". |

### Three defects worth fixing regardless
1. **Orientation is not baked into the file.** TripoSR meshes are x-forward / z-up. The fix is a viewer-side rotation in two places (`threed-studio/components/GlbViewer.tsx`, and `asset-library/components/AssetDetailsPanel.tsx`, which applies it to every GLB with `origin === 'generated'`). Save As and Save to library copy the raw file, so in a composition or any other tool the model lies on its side. A second generator would be rotated wrongly in the library.
2. **The viewer downloads its lighting from a CDN.** `<Stage environment="city">` makes drei fetch `potsdamer_platz_1k.hdr` from `raw.githack.com` (confirmed in `node_modules/@react-three/drei/core/useEnvironment.js`). The TSX builder refuses exactly this for compositions. I did not test the viewer offline.
3. **The catalogue says "textured 3D mesh"**; the output is vertex colours.

Side note: `@remotion/three` and `@remotion/compositor-win32-x64-msvc` are `^4.0.435` in `package.json`, against the no-caret rule.

### Versus the sibling pages

| | Image Studio | Video Studio | 3D Studio |
|---|---|---|---|
| Folders, multi-select, bulk delete | yes | yes | no |
| Model / provider picker | yes | yes | no |
| Advanced parameters | yes | per model | no |
| Bulk / queued jobs | bulk panel | job cards | one job |
| Resizable panel | yes | yes | fixed 300 px |
| Cloud providers | yes | yes | no |
| Run a Flow on a result | yes | yes | no |
| Follow-on actions | use as input, remove background, copy | save | save only |

### Planned, never built
- `docs/local-3d-models-plan.md`: asset-library picker as input, "Generate one" link to images, one-button text→3D, texture on/off, licence badges, an "include 3D assets" picker in TSX generation, history and batch queue, the trellis.cpp runtime, more models.
- `docs/ai-runtime-implementation-plan.md`: the `generate_3d` agent tool, Flows node and `model3d` artifact (§7b); texture baking ("off in V1"); depth estimation as model #3 ("enables parallax moves on stills"); the rented-GPU test of 512³. The "Library meshes" prompt section was written with no caller and has since been replaced by the builder's library tools.

## 2. What leading tools do that matters for video

| Pattern | Best example | Why it matters here |
|---|---|---|
| Scene → still → AI video | Meshy: place the model in a 3D scene, render an image, "send to video" | The model becomes a controllable first frame. |
| Turntable export with transparent background | 3D AI Studio "Model Spinner": speed, direction, camera angle, solid / gradient / transparent, MP4 | The most direct 3D→video feature; needs no AI. |
| Native 3D layer lit by an HDRI | After Effects Advanced 3D: GLB / GLTF / OBJ / FBX import, environment lights, shadows | Sets what creators expect: drop a model, light it from an image. |
| Video export from a 3D timeline | Spline: duration, fps, resolution; image-sequence ZIP | Renders the animation, not a screen recording. |
| Utility shelf | 3D AI Studio: format conversion, GLB compression, mesh repair, add base, stager | Cheap, no AI, makes any model usable. |
| Multi-image input | Meshy Multi-Image (1–4 images), Rodin (up to 5) | Fixes the invented back of a single-photo model. |
| Retexture without changing shape | Meshy Retexture, by prompt or 1–4 reference images | Colour variants of one product. |
| Mesh controls | Meshy: target polycount 100–300,000, quad / triangle; Rodin quad mode | Mostly for game use; a "lighter file" slider is enough for video. |
| Pose, rig, motion | Meshy: A/T pose, skeleton templates (Mixamo, UE5), up to 10 actions in one file, Text to Motion | Animated characters. `useModelAnimation` already plays clips frame-accurately. |
| Parts | Tripo segmentation, Hunyuan3D Studio part generation | Enables exploded views. |
| Depth parallax from one photo | Immersity AI; DepthFlow (open source, Depth Anything V2, presets, depth of field) | 3D-looking motion with no mesh. |
| Splats beside meshes | Spark for three.js; offline frames via `autoUpdate: false` + `await spark.update()` | Feasible in a render; no relighting or shadows documented. |

Other findings: Luma Genie was shut down on 1 Jan 2026 (secondary sources). Project Neo is still a beta aimed at 3D shapes and type for 2D design. DaVinci Fusion imports USD and FBX, with GLB not documented, so a rendered clip with alpha is the right hand-off to editors. Canva's "3D model generator" produces 3D-style images. I found nothing usable on Cavalry, Rive, Jitter, Womp, Kaedim or CSM.

## 3. Proposed 3D Studio

**Two views, one page.** *Gallery* (default) and *Workbench* (opens on a model; replaces the modal lightbox, because the viewer is where the work happens).

### Gallery view
- **Left panel "Create"** (resizable 280–480, as in Video Studio), with mode tabs:
  - **Image:** drop zone, From Image Studio, From Assets, remove background.
  - **Multi-view:** front / back / left / right slots; enabled only when the chosen model supports it.
  - **Text:** prompt → Image Studio's engine makes 1–4 candidates with a 3D-friendly suffix (one object, centred, plain background) → pick one → 3D. Shown as two steps.
  - **Import:** GLB / GLTF / OBJ / FBX from disk or library, converted to a normalised GLB. Many creators already have a product or stock model; this gives them the viewer and the video path with no AI.
- **Model picker:** rows from the catalogue, grouped Local and Cloud. Badges: Textured, PBR, Multi-view, Text, Rigged, Splat. Each row shows time estimate, VRAM fit, and price for cloud. Options render from the profile's zod schema under an "Advanced" fold.
- **Centre:** folders, multi-select, bulk delete, rename, search, and job cards so several generations can queue (copy `VideoJobCard` / `useVideoJobs`).

### Workbench view
- **Centre:** large viewer, with a filmstrip of the model's stills and rendered clips beneath it.
- **Right inspector, three tabs:**
  - **Look.** Lighting preset (Soft studio, Product, Dramatic, Outdoor, Dark rim). Environment from 4–6 bundled 1k HDRIs or the user's `.hdr`, with rotation and intensity. Exposure. Background (transparent, colour, gradient, blurred environment). Ground (contact shadow, reflective floor, none). Material view (as made, clay, wireframe, normals). Auto-rotate. Saved as `look.json` beside the mesh.
  - **Model.** Stats (triangles, materials, textures, size, clips). Fix orientation (90° turns, "this is the front", drop to ground, centre, scale to 1 unit). Lighter file (simplify slider, texture resize, meshopt compression). Play animation clips. Export.
  - **Use in video.** Section 4.
- **Camera bookmarks:** save view A and view B; a camera move goes A→B.

**One look, two renderers.** Put the look description and the scene that draws it in `src/shared/`, used by both the in-app `<Canvas>` and the Remotion `<ThreeCanvas>`. Otherwise the render will not match the viewer.

**Post-generation actions:** save or auto-save to library, snapshot, render clip, animate with AI, make a shot, add to Studio project, retexture (when a model offers it), regenerate with another model, duplicate, export.

## 4. The 3D → video path

**(a) One-click turntable / camera move.**
- Presets: 360 spin (seamless loop), hero arc (front 120° only, the default for single-photo models because their backs are invented), push-in, rise, orbit + push, A→B.
- Controls: seconds, direction, elevation, lens, format (16:9 / 9:16 / 1:1), background, shadow.
- Output: MP4, or transparent WebM / ProRes 4444.
- Builds on: the template working copy (`template-stage.ts`), the render queue (`transparent`, `prores`, `vp9` already exist), `@vidtsx/three-assets`, and the GPU GL backend probe.
- Missing: a `model` file control for templates; a "length" control (listed as a gap in `templates-plan.md`); a first three.js template verified end to end; an IPC that stages and enqueues from 3D Studio; filing the clip back under the model. PNG sequence is not a render codec today.

**(b) Use in a composition.**
- A kit component, for example `<ModelStage src look move />`, that normalises size and orientation, applies the look, lights, ground and camera move. Five lines in the builder prompt would make AI-written 3D shots far more reliable than hand-built lighting each time.
- A "Make a shot with this model" button that starts a TSX job with `assets: [{ path }]` and a starter prompt.
- Missing: cross-screen hand-off (the Flows `sessionStorage` pattern in `useFlowHandoffs.ts` can be copied), and the Creator showing attached files other than images.

**(c) Send to the Studio timeline.**
- V2.0: place the rendered clip as an ordinary video clip. Transparent WebM over footage in Studio is still unverified (`templates-plan.md`), so test that first.
- Next: "3D model shot", the turntable template inserted as a shot with no AI call.
- Later: a native model clip with a keyframed camera.

**(d) Still → Image Studio or first frame for Video Studio.**
- Snapshot at a chosen size with transparent background, then "Animate with AI" pre-fills Video Studio's image-to-video. Two bookmarks give a first and last frame. This is Meshy's workflow, with the user's own video models.
- Missing: snapshot capture in the viewer, an entry point that files a PNG into Image Studio (the background-removal result is the nearest pattern), and a Video Studio pre-fill.

**(e) Depth parallax.**
- No code exists. The rendering half is plain three.js (a plane displaced by a depth map, small camera move) and fits the same template. The depth map needs a model, which is the other agent's call.
- Offer it in Image Studio as "3D motion" and here as a fast mode. Keep moves small; there is no fill-in behind edges.

## 5. Prioritised list

### Must have for V2.0

| # | Item | Value | Effort | Builds on |
|---|---|---|---|---|
| 1 | Bake orientation, centre, ground and scale into the saved GLB; drop both viewer rotations | Models are upright everywhere | S | runner (trimesh) or gltf-transform in main |
| 2 | Bundle HDRIs; viewer works offline; lighting presets, ground shadow, backgrounds, auto-rotate, clay view, stats | The model looks good the moment it appears | M | `GlbViewer.tsx` |
| 3 | Model-agnostic page: picker, options from descriptors, no hard-coded TripoSR, wider entry schema | Required before any second model ships | M | `registry.ts` descriptors |
| 4 | Workbench view with saved look | A place to work, not a popup | M | lightbox, shared viewer |
| 5 | Turntable / camera-move render to the queue, opaque and transparent | The main reason 3D is in the app | L | templates, render queue, three-assets |
| 6 | Snapshot → library / Image Studio, and "Animate with AI" | Links 3D to image and video generation | S–M | viewer, Video Studio input |
| 7 | Gallery parity: folders, multi-select, bulk delete, job cards, resizable panel, From Assets | Matches the sibling pages | M | copy from `video-studio` |

### Next

| Item | Value | Effort | Builds on |
|---|---|---|---|
| Import existing models (decode Draco on import; the app's loaders refuse Draco and KTX2) | Works for people with a product model | M | three loaders, gltf-transform |
| "Make a shot with this model" + `<ModelStage>` kit component | Reliable AI-written 3D shots | M | TSX job `assets`, shot kit |
| `generate_3d`, `render_model_clip`, `render_model_still` as agent tools and Flows nodes | Automation | M | descriptors, tool registry |
| Text → 3D chain | Beginners start from words | M | image engine |
| Mesh tools: simplify, texture resize, meshopt; export OBJ / STL / USDZ | Smaller files, other apps | M | gltf-transform + meshoptimizer, three exporters |
| Cloud 3D through fal with the user's key | Quality without a GPU | M | fal provider, video job pattern |
| Multi-view input; animation clip playback; camera bookmarks | Better models, characters, custom moves | S–M each | `useModelAnimation` |
| Logo or text to 3D (extrude an SVG or type) | Intros and logo stings, no AI | S–M | three `ExtrudeGeometry` |
| "3D model shot" in Studio without AI | Editable 3D on the timeline | L | templates, shots |

### Later
- Depth parallax (needs a depth model).
- Gaussian splats: view and render with Spark; three is pinned at 0.183.2 and the native splat renderer arrived in r186.
- Rigging, motion presets, text-to-motion.
- Parts and exploded views.
- Multi-object scene stager.
- Native model clip with keyframes.
- PNG sequence output.
- Retexture by prompt.

## 6. Flows and agents

- **New artifact kind `model3d`** (GLB + preview + stats) and a matching Flows port type. `ARTIFACT_KINDS` is checked at package install, so packages that use it need a higher `minAppVersion`.
- **Tools (ids are append-only, so name them once):**

| Tool | In → out |
|---|---|
| `generate_3d` | image → model3d |
| `render_model_clip` | model3d → video (preset, seconds, transparent) |
| `render_model_still` | model3d → image |
| `optimize_model` | model3d → model3d |
| `input_model_library`, `input_model_file` | → model3d |
| `save_to_library` | accept model3d |

- **Studio agent:** `insert_model_shot` (place a model shot at a time).
- **Built-in flow:** "Product photo → spin clip" (image → remove background → generate 3D → render clip → save).
- **Run-flow menu** on 3D results (today it handles image and video only).
- Python jobs already serialise on one GPU inside the service. Flows should show the descriptor's time estimate and use the existing "not ready" result to ask before installing the runtime.

## 7. Risks and open questions

- **TripoSR may be too weak for product spins.** A full turn shows the invented back. Hero arc as default reduces this, but turntable quality depends on the models the other agent recommends.
- **Viewer and render can drift** unless the look is one shared module.
- **Render speed** on machines without a usable GPU GL backend; measure a 1080p HDRI + shadow turntable on software GL before promising one click.
- **Alpha WebM over footage in Studio** is untested.
- **FBX export:** I know of no maintained JS exporter; skip it or take it from cloud providers.
- **HDRI licence:** Poly Haven files are CC0 as far as I recall; I did not re-check.
- **Cloud prices** vary widely by endpoint (about $0.02 to $0.80 per model in aggregator listings, unverified).
- **Mac:** the Python runtime is Windows-only today; the viewer, import, turntable and mesh tools are not. That favours the no-AI items.

Questions for you:
1. Is the turntable template (item 5) in scope for 2.0, given it needs the first verified three.js template?
2. Should generated models save to the asset library automatically?
3. Is "Import a model" wanted in 2.0, or does 3D Studio stay generation-only?
4. Default clip background: transparent (for overlays) or a backdrop?
5. Cloud 3D through fal in 2.0 or after?

## 8. Sources

Code and docs (all under `d:\repos\VidTSX-STUDIO\`):
- `src\features\threed-studio\`
- `src\shared\components\GlbViewer.tsx`
- `src\features\asset-library\components\AssetDetailsPanel.tsx`
- `src\main\ipc\sd3d-handlers.ts`, `src\main\ipc\threed-studio-handlers.ts`
- `src\main\services\python-models\registry.ts`, `request-builder.ts`, `service.ts`
- `resources\pipelines\triposr\runner.py`
- `src\shared\tsx-engine\vidtsx-three-assets.ts`
- `src\main\services\tsx-builder\builder-prompt.ts`, `builder-asset-tools.ts`
- `src\main\services\studio\shot-build-request.ts`
- `src\shared\ipc\types\tsx-jobs.ts`, `render.ts`
- `src\shared\types\templates.ts`, `agents.ts`
- `src\main\services\agents\tools\registry.ts`
- `docs\local-3d-models-plan.md`, `docs\ai-runtime-implementation-plan.md`, `docs\templates-plan.md`

Web:
- Meshy API changelog: https://docs.meshy.ai/en/api/changelog
- Meshy Image to 3D: https://docs.meshy.ai/en/api/image-to-3d
- Meshy scene → video guide: https://docs.meshy.ai/en/webapp/guides/scene-video/video-generation
- Meshy 3D to Image / Image to Video: https://help.meshy.ai/en/articles/12094312-how-to-use-the-3d-to-image-image-to-video-feature
- 3D AI Studio Model Spinner and utilities: https://docs.3daistudio.com/utilities/model-spinner
- Rodin Gen-2 (Runware docs): https://runware.ai/docs/models/hyper3d-rodin-gen-2
- Rodin Gen-2.5 (Scenario): https://help.scenario.com/articles/3791851266-rodin-hyper3d-gen-2-5-models-the-essentials
- Tripo Studio (sponsored coverage): https://resident.com/resource-guide/2026/02/18/from-idea-to-asset-how-tripo-studio-supports-real-world-3d-production
- Tripo 3.0: https://www.tripo3d.ai/blog/introducing-tripo-new-algorithm3
- Hunyuan3D Studio paper: https://arxiv.org/html/2509.12815v1
- Hunyuan3D Studio 1.1: https://cgworld.jp/flashnews/01-202512-Hunyuan3DStudio.html
- After Effects 3D models: https://helpx.adobe.com/after-effects/using/3d-compositing-in-after-effects.html
- After Effects Advanced 3D renderer: https://helpx.adobe.com/after-effects/using/advanced-3d-renderer.html
- Project Neo release notes: https://helpx.adobe.com/project-neo/help/release-notes.html
- Spline video export: https://docs.spline.design/exporting-your-scene/files/exporting-as-video.md
- Spline image sequences: https://docs.spline.design/exporting-your-scene/files/exporting-image-sequences.md
- Spline AI generation: https://spline.design/solutions/ai-3d-generation
- Fusion USD / FBX import: https://davinciresolveclub.com/import-3d-models-davinci-resolve-fusion/
- Luma Genie shutdown: https://fast.io/resources/luma-ai-review-2026/ and https://radiancefields.com/luma-ai
- Canva 3D generator: https://www.canva.com/ai-3d-model-generator/
- Immersity AI review: https://www.toolsforhumans.ai/ai-tools/immersity-ai
- DepthFlow: https://pypi.org/project/depthflow/
- Spark overview: https://sparkjs.dev/docs/overview/
- SparkRenderer: https://sparkjs.dev/docs/spark-renderer/
- three.js r186 splat renderer: https://radiancefields.com/three.js-ships-its-native-gaussian-splat-renderer-and-splat-raycasting-in-r186
- gltf-transform functions: https://gltf-transform.dev/functions
- gltf-transform simplify: https://gltf-transform.dev/modules/functions/functions/simplify
- drei Stage: https://drei.docs.pmnd.rs/staging/stage
- model-viewer docs (page did not load; attributes from memory): https://modelviewer.dev/docs/index.html
- Remotion transparent videos: https://www.remotion.dev/docs/transparent-videos
- fal 3D endpoints: https://fal.ai/models/fal-ai/hunyuan-3d/v3.1/rapid/image-to-3d/llms.txt and https://fal.ai/models/fal-ai/triposr
- 3D API price comparison (vendor blog): https://www.3daistudio.com/blog/best-3d-model-generation-apis-2026
