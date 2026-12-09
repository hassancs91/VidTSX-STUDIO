<!--
Research report: Video Studio page: audit and upgrade proposal.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Video Studio: audit, market patterns and a V2.0 upgrade proposal

**Short version.** Video Studio today is a one-shot form plus a gallery. The engine reaches the main input routes (text, first/last frame, Seedance references), but the page has no workflow around a clip: no saved recipe, no re-run or variations, no "continue", no prompt help, and no way to send a clip to the Studio timeline or the asset library. The leading tools win on exactly that workflow. I recommend turning the page into a shot workbench (composer, history with recipes, clip actions) and using the Studio timeline as the sequence assembler instead of building a second one.

**Scope notes.**
- I read the code on branch `end-to-end-p0`, which is 342 commits behind `main`.
- `src/features/video-studio` is identical on `main`. `main` adds the Kling 3 / Kling 4 dialects and the `join_clips` tool.
- Research only; nothing in the repo was edited.

---

## 1. Audit

### What a user can do today

| Area | Today (file) |
|---|---|
| Modes | Generate, Frames, Reference; a tab shows only if the model has that route (`VideoControlPanel.tsx`, `shared/video/model-constraints.ts`) |
| Frames | First frame required; last frame where the model supports it. Images come only from the reference-image library (upload or drop) |
| Reference | Seedance 2.x only: images (9, or 30 on 2.5), videos (3 / 10), audio (3 / 10). The user types `@Image1`, `@Video1` by hand |
| Settings | Duration (chips or slider), aspect, resolution, audio toggle, all clamped to the model (`shared/components/VideoModelFields.tsx`) |
| Model choice | Provider dropdown, then a native `<select>` showing "name — tagline" |
| Cost | One line under the button: rate × seconds |
| Jobs | Cards with elapsed time, step progress for local models, Cancel, Dismiss; several can run at once (`useVideoJobs.ts`) |
| Gallery | Grid, hover preview, one-level folders, drag to folder, multi-select (delete only), lightbox (play, copy prompt, Save As, Delete), "Run a flow on this" |

### What a user cannot do

- **No recipe.** `VideoStudioEntry` stores prompt, model, aspect, duration, hasAudio and size. It does not store provider, resolution, seed, mode, input frames, references or cost. So "reuse settings", "re-run" and "variations" cannot be built without a schema change.
- **No prompt help.** No enhance, camera or style presets, templates, negative prompt or per-model guidance.
- **No variations, seed or bulk.**
- **No clip actions.** No continue/extend, use-a-frame, trim, join, reframe, upscale, interpolate, add sound or lip sync.
- **No route out.** A clip made here lives only in Video Studio's own store. It is not in the Asset Library and cannot be sent to the Studio timeline. Only the agent and flow paths file clips into the library (`main/services/library/generate-video-asset.ts`).
- **Jobs are in memory.** A restart drops the cards; `video-handlers.ts` says "jobs do not survive app restarts", and the plan doc lists this as known gap 6. Jobs started by Flows or agents show no card here.
- **Thin gallery.** No search, filter, sort or favourites. `VideoCard` forces a 16:9 crop, so 9:16 clips are cut. The lightbox shows legacy "cr" credits, not dollars.
- **Code size.** `VideoControlPanel.tsx` is 324 lines, already over the project's 300-line rule.

### Versus Image Studio

| Image Studio has | Video Studio |
|---|---|
| Content presets and style presets (user-editable) | None |
| Images 1–4 per run | Always one clip |
| Bulk mode (up to 50 prompts, JSON import, concurrency, import event from other screens) | None |
| Advanced per-model params (schema-driven) | None |
| "Use as Input" on a result | None |
| Remove background | No clip tools |
| Copy to clipboard | None |

Video Studio is ahead on two things: a cost estimate and a "Run a flow on this" button.

### Engine capabilities that exist but are not reachable from the page

| Capability | Where | Note |
|---|---|---|
| Seed | `VideoGenerateRequest.seed`, engine, local provider | Panel never sends it. Honoured by Veo, Wan 2.5, Seedance 1 and local; Seedance 2.x and Kling ignore it |
| "Auto" duration | `durationRange.auto` on Seedance 2.x | Slider offers only min–max |
| Local negative prompt, steps, CFG, sampler, size, fps | `local-video-engine/types.ts`, `prompt-adapter.ts` | `VideoProviderRequest` does not carry them. Local durations are fixed at 2–5 s |
| Job list across surfaces | `videoEngine.listJobs()` | UI tracks only its own submissions |
| Library filing with brand tag | `fileVideoAsset` | Agents and flows only |
| Frame extract, trim, concat | `main/services/media/video-edit.ts` | Flow nodes and agent tools only |
| Join with dip-to-black, target size and fps, cover/contain | `join-clips.ts` (on `main`) | Flow node only |
| Sound effects, music, speech | `generate_audio`, `text_to_speech` (ElevenLabs) | Not reachable from the page |
| Kling 3 / Kling 4 (start + end frame, up to 30 s) | `main` only | Works once merged |

The engine has **no** notion yet of video-to-video editing, motion or pose reference, lip sync, true extend, multi-shot parameters, camera-control parameters, a cloud negative prompt, or several outputs per job. Each needs new request fields and dialect work.

---

## 2. What the leading tools do that matters for our users

| # | Pattern | Who does it best | Why it matters here |
|---|---|---|---|
| 1 | Start frame, end frame, then several keyframes | Kling 4.0 (up to 10 keyframes, 3–30 s; vendor guide), Luma Ray3.2 (up to 16; press) | The most reliable control for beginners: show the model where to start and end |
| 2 | Named references you @-mention | Google Flow (type "@" to pull an asset), Kling Elements (multi-angle images plus a voice), Seedance `@Image1` | Consistent character or product. We already have the engine route; it only lacks the UX |
| 3 | Continue / extend a clip | Flow Extend (continues from the clip's final second), Midjourney Extend, Wan2GP "Continue Video", FramePack Studio | Clips are 5–15 s; every real video needs chaining |
| 4 | Storyboard / multi-shot | LTX Studio (script to shots, reusable Elements), Kling 3.0 multi-shot (up to six cuts), Flow Scene Builder (reorder, trim) | Turns "a clip" into "a video" |
| 5 | Camera-move presets | Higgsfield (dozens of named moves; counts vary by source), Hailuo Director mode (`[Push in]`, `[Pan left]`) | Beginners do not know camera vocabulary |
| 6 | Enhance prompt | Runway, Adobe Firefly, Veo's rewriter toggle, Wan2GP's per-model enhancer | A short idea becomes a prompt the model follows |
| 7 | Draft first, then final | Higgsfield tells users to test on Seedance 2.5 Draft | Controls spend |
| 8 | Understandable model catalogue | Freepik "Auto" picks the model; Higgsfield gives each model a one-line strength; Runway has a model router | Our `<select>` assumes the user knows the models |
| 9 | Variations and re-roll | Midjourney (four clips per job, low/high motion, auto/manual) | Video output is a lottery; people pick the best of several |
| 10 | Queue plus recipe | Wan2GP (reorder and edit queued jobs, extract settings from any result), FramePack Studio (queue import/export, settings JSON), Runway (estimate while running, final cost after) | Essential for slow local jobs |
| 11 | Post tools on the clip | Luma reframe, Firefly Boards with Topaz upscale, Flow insert/remove object, Runway Aleph 2 prompt edits, Krea upscale | Finishing without leaving the page |
| 12 | Asset organisation | Flow (collections, search, filter, sort), Luma Boards | Our gallery has folders only |
| 13 | Sound in or beside the clip | Kling 3, Veo 3.1 and Seedance 2.x generate audio natively; Runway added separate speech, SFX and music models in 2026 | Fits the coming Audio Studio |

One market fact to keep in mind: **OpenAI shut down the Sora app and web experience on 26 April 2026 and scheduled the API to stop on 24 September 2026.** Its storyboard was a good reference, but it shows why our dialect-per-family design is right and why no feature should depend on one vendor.

Source quality: Kling, Runway, Google, Wan2GP and FramePack Studio facts come from their own pages. Higgsfield counts, Krea, Pika and Hailuo 3 details come from reviews or vendor marketing and are approximate. Freepik's docs page refused the fetch; the "Auto" detail comes from a search summary of its docs.

---

## 3. Proposed Video Studio for V2.0

### Layout

**Left: Composer** (the current panel, resizable, split into small components).

1. **Mode row by intent**, not API route:
   - Text to video
   - Animate an image
   - Start + end frame
   - Characters & references
   - Continue a clip

   Modes the chosen model cannot do stay visible but disabled, with a "switch to a model that can" link.
2. **Model card**: name, where it runs (Local / fal / BytePlus), price, badges. Clicking it opens the model picker.
3. **Prompt box with a tool row**: Enhance, Camera, Style, Templates, and "@" chips for attached references.
4. **Input slots** with thumbnails. Each slot accepts: a dropped file, the reference library, "Pick from Images", "Frame from a clip", or "Make a start frame" (opens Image Studio with the prompt carried over).
5. **Settings**: duration, aspect, resolution, audio; a Draft / Final switch; Variations 1–4; Advanced (seed, and negative prompt, steps and CFG for local models).
6. **Footer**: a full cost line ("3 clips × 5 s × $0.07 = $1.05") and Generate.

**Centre: History.**
- A "Running" strip on top with every job, including those from Flows and agents. It survives a restart.
- A filter bar: search, model, aspect, favourites, source.
- Results grouped by run, so variations sit side by side at their true aspect.

**Clip view** (replaces the lightbox): player on the left, the full recipe on the right, an action bar underneath.

No second timeline. Selecting several clips offers "Send to Studio as a sequence" and "Join into one clip".

### Generation modes and what they map to

| Mode | Engine route | Status |
|---|---|---|
| Text to video | text route | Exists |
| Animate an image | `firstFrame` | Exists |
| Start + end | `firstFrame` + `lastFrame` | Exists (Seedance, Kling) |
| Characters & references | `references` | Exists (Seedance 2.x) |
| Continue a clip | extract last frame, then `firstFrame`, prompt prefilled | New glue only |
| Edit a video, Motion from a video, Talking / lip sync | none | Later; needs new dialects |

### Model picker

A dialog with one card per model **across providers** (today the user must pick the provider first).

- Each card shows: name, a one-line "best for", capability badges (Audio, Start + End, References, max length, max resolution, Local / free), price for a 5 s clip, and a speed class.
- Tabs: Recommended, Cloud, Local, All.
- A plain rule-based **Auto** entry picks the cheapest model that supports the chosen mode and settings, and names its pick and price before running.
- Data needed: two or three new catalogue fields (`bestFor`, `speed`, `recommendedFor`). The rest is already in `VideoModelInfoIpc`.

### Prompt tools

- **Enhance**: an LLM rewrites the idea using a short guide per model family (subject, action, camera, light, sound). The result is shown as an editable draft with Undo and never replaces the prompt silently.
- **Camera chips**: about twelve moves (push in, pull out, orbit, pan, tilt, crane, handheld, static, drone, dolly zoom, and so on). Each inserts a plain phrase, or bracket syntax for the Hailuo dialect.
- **Style chips and shot templates**: the same pattern as Image Studio's presets, with templates per use case (product spin, room walk-through, b-roll for a talking head, logo reveal).
- **Describe my image**: a vision model looks at the start frame and proposes three motion prompts.
- **Reference chips**: attaching a file adds an "@Image1" chip the user clicks to insert.

### Actions on a clip

| Action | How |
|---|---|
| Reuse settings, Vary, Retry | Stored recipe |
| Continue from last frame, Use this frame as start | `extractFrame` |
| Favourite, Move, Save As, Add to library | `fileVideoAsset` |
| Send to Studio timeline | Library import plus a hand-off event |
| Run a flow | Exists |
| Trim, Join, Reframe to 9:16 / 1:1 | Existing ffmpeg and `join_clips` |
| Upscale, 60 fps, Add sound, Lip sync | "Next" group |

---

## 4. Prioritised feature list

Effort: S = about a day, M = two to four days, L = a week or more.

### Must have for V2.0

| # | Feature | User value | Effort | Builds on |
|---|---|---|---|---|
| 1 | Store the full recipe; Reuse / Vary / Retry | Stop retyping; iterate on a good result | M | `video-studio-db.ts`, `VideoJobRequestSummary`, `VideoStudioEntry` |
| 2 | Send to Studio timeline and Add to library | Clips stop being stranded | M | `fileVideoAsset`, `studio/agent-tools/library-import.ts`, the hand-off event used by `RunFlowMenu` |
| 3 | Continue from last frame, plus "use this frame" | Chained shots, the base of every longer video | S–M | `media/video-edit.ts` extract frame, Frames mode |
| 4 | Start-frame hand-off: pick from Images, "Animate" button on image cards | The image-then-video path most tools teach | S | `GalleryImagePickerField.tsx`; 3D Studio's `ImageStudioPickerDialog` (move to `shared`) |
| 5 | Model picker cards, merged providers, badges, price | Beginners can choose | M | `VideoModelInfoIpc`, `video-model-entries.ts`, `video-model-prices` |
| 6 | Enhance prompt, camera and style chips, reference chips | Better first results | M | `generate_text` tool and LLM bindings, Image Studio preset pattern |
| 7 | Variations 1–4, seed, Draft switch | Pick the best; cheap tests | S | `seed` already in IPC; N submits; resolution list |
| 8 | Persistent job list covering all surfaces | No lost paid clips; one place to watch | M | `VideoJobRecord` is plain JSON built for this, `listJobs()` |
| 9 | Gallery basics: search, filter, favourites, true aspect, multi-select move/send, cost in dollars | Usable history | S–M | `useVideoGallery.ts`, `VideoCard.tsx` |

### Next

| Feature | User value | Effort | Builds on |
|---|---|---|---|
| Sequence helper: script to shot list (LLM), per-shot prompts, auto-chain, then Join or Send to Studio | Storyboard without a second editor | L | `join_clips`, Studio project import, item 3 |
| Trim, Join, Reframe on the clip | Finish small jobs in place | M | `trimVideo`, `concatVideos`, `join_clips` (cover / contain) |
| Add sound and music to a clip | Silent models become usable | M | `generate_audio` (ElevenLabs), a mux step |
| Upscale and 60 fps through fal | Sharper finals | M | fal provider; fal lists Topaz video upscale with optional frame interpolation |
| Lip sync / speech onto a clip | Talking shots | M–L | fal lip-sync endpoints, `text_to_speech`; needs a policy decision |
| Bulk mode with a spend cap | Batch b-roll | M | Image Studio `bulk-generation.ts` |
| Saved characters / products (named reference sets, brand-tagged) | Consistency across videos | M | Reference library, brand store, `references` route |
| Local advanced params | Power users on local models | S–M | `ImageParamFields` pattern, `LocalVideoRequest` |
| Side-by-side compare | Choosing between variations | S | Gallery |

### Later

- Video-to-video editing (Runway Aleph, Luma Modify).
- Motion or performance transfer (Kling Motion Control, Runway Act-Two).
- A multi-keyframe timeline (Kling 4).
- Native multi-shot parameters.
- Insert / remove object.
- Mood boards.
- Local post-processing (RIFE, SeedVR, as Wan2GP does).
- LoRA support.
- A learned model router.

---

## 5. Connections to the rest of the app

- **Studio timeline**: "Send to Studio" on one clip or an ordered selection. File to the library, import into the open project (or a new one), place on the b-roll lane. The reverse path too: a "Generate b-roll here" action in Studio opens Video Studio with the aspect and duration prefilled.
- **Image Studio**: an "Animate" button on image cards opens Video Studio in "Animate an image" with that image in the start slot. "Make a start frame" goes the other way, carrying the prompt.
- **Audio Studio**: generated voice, music and effects appear as pickable inputs for "Add sound" and lip sync. Clips with native audio offer "Open audio in Audio Studio".
- **Asset library**: the open question is whether to keep two stores. The simplest rule for 2.0 is that every clip is also filed in `generated/` (brand-tagged, prompt as description), so library search finds it.
- **Flows**: "Save this recipe as a flow" for a chained sequence (image, video, join). This is the interior-staging pattern made generic.
- **Agents**: the stored recipe gives `generate_video` results the same Reuse / Vary actions. The agent tools should accept the new fields (variations, draft, references).
- **Render queue**: join and reframe renders run through the Remotion renderer, so show them in the queue and not as a hidden spinner.

---

## 6. Risks and open questions for the owner

1. **Two stores.** Should the gallery become a view over the Asset Library, or stay separate with auto-filing? This decides how item 2 is built.
2. **Spend.** Variations and Auto multiply cost. I suggest a confirmation above a set amount and a session total. Estimates use one rate per model, so Kling 3 with audio is under-quoted ($0.112 versus $0.168 per second).
3. **"Continue" is not a true extend.** A last-frame hand-off can jump in motion, drift in quality and break audio. Label it honestly; true extend endpoints are per-model work.
4. **Seedless models.** On Seedance 2.x and Kling, "Vary" is just a re-run and "lock seed" must be hidden.
5. **Which LLM for Enhance?** A provider model needs a key; the local model has a load cost. Default on or off?
6. **Likeness features.** Lip sync and character references carry deepfake risk (Sora's closure followed that controversy). Decide the policy before building; every new output must still pass the content-safety clip store.
7. **Bundled ffmpeg is stripped.** No fade, pad or fps filters, so joins and letterboxing go through a Remotion render (slower), and local interpolation is not possible without a new binary.
8. **Merge order.** Prism restyles the same files on another branch, and the Images / Videos component fork doubles the cost of every gallery feature. Land this after Prism, and consider sharing the gallery pieces first.
9. **Recipe inputs.** Keep copies of the input frames (disk growth) or paths (which can break)?
10. **Naming.** The sidebar says "Videos". With an Audio Studio coming, should it become "Video Studio"?

---

## 7. Sources

**Runway**
- https://runway.com/en/changelog
- https://help.runwayml.com/hc/en-us/articles/50012632982163-Enhancing-your-Prompts (found by search; fetch refused)

**Kling**
- https://kling.ai/blog/kling-video-3-0-ai-director-features-guide
- https://kling.ai/blog/kling-video-3-omni-multi-shot-native-audio-guide
- https://kling.ai/blog/kling-4-multiple-keyframes-guide
- https://kling.ai/feature/kling-4-ai-video-generation

**Google Flow / Veo**
- https://blog.google/innovation-and-ai/models-and-research/google-labs/flow-updates-february-2026/
- https://blog.google/technology/ai/veo-updates-flow/
- https://support.google.com/flow
- https://docs.cloud.google.com/vertex-ai/generative-ai/docs/video/turn-the-prompt-rewriter-off

**Sora shutdown**
- https://9to5google.com/2026/03/24/openai-shutting-down-sora-video-generation-app-but-without-explaining-why/
- https://the-decoder.com/disney-pulls-out-of-openai-partnership-after-sora-app-and-api-gets-killed-just-months-after-launch/

**Luma**
- https://cmotech.uk/story/luma-launches-ray3-2-with-tighter-ai-video-control
- https://lumalabs.ai/news/ray3-modify

**LTX Studio**
- https://ltx.studio/blog/top-ltx-studio-features (the release-notes page failed to load)

**Higgsfield**
- https://higgsfield.ai/enterprise-help-center/platform/ai-models
- https://higgsfield.ai/blog/WAN-AI-Camera-Control-Your-Guide-to-Cinematic-Motion

**Hailuo / MiniMax**
- https://docs.comfy.org/tutorials/partner-nodes/minimax/overview

**Freepik, Krea, Pika (secondary)**
- https://www.freepik.com/ai/docs/video-ai-models
- https://www.krea.ai/apps/video-editing
- https://genra.ai/blog/pika-2-5-complete-guide-review

**Adobe Firefly**
- https://helpx.adobe.com/firefly/work-with-audio-and-video/work-with-video/enhance-your-prompt-for-video-generation.html
- https://www.redsharknews.com/adobe-firefly-expands-ai-video-tools-with-precision-editing-camera-control-and-firefly-video-editor

**Midjourney**
- https://docs.midjourney.com/docs/video
- https://updates.midjourney.com/introducing-our-v1-video-model/

**Local tools**
- https://github.com/deepbeepmeep/Wan2GP (v19.292, 12 Nov 2026)
- https://github.com/colinurbs/FramePack-Studio
- https://comfy.org/workflows/video_wan_vace_flf2v-45c0ce6bcf2e/
- https://docs.comfy.org/tutorials/video/wan/wan-flf.md
- https://pinokio.co/apps/github-com-colinurbs-fp-studio

**fal post-processing endpoints**
- https://fal.ai/models/fal-ai/topaz/upscale/video/api
- https://fal.ai/models/fal-ai/sync-lipsync
- https://fal.ai/models/fal-ai/latentsync

## Key repo files

- `d:\repos\VidTSX-STUDIO\src\features\video-studio\components\VideoControlPanel.tsx`
- `d:\repos\VidTSX-STUDIO\src\features\video-studio\components\VideoGallery.tsx`
- `d:\repos\VidTSX-STUDIO\src\features\video-studio\components\VideoCard.tsx`
- `d:\repos\VidTSX-STUDIO\src\features\video-studio\components\VideoLightbox.tsx`
- `d:\repos\VidTSX-STUDIO\src\features\video-studio\hooks\useVideoJobs.ts`
- `d:\repos\VidTSX-STUDIO\src\shared\ipc\types\video.ts`
- `d:\repos\VidTSX-STUDIO\src\shared\ipc\types\video-studio.ts`
- `d:\repos\VidTSX-STUDIO\src\shared\presets\video-model-entries.ts`
- `d:\repos\VidTSX-STUDIO\src\video-engine\types.ts`
- `d:\repos\VidTSX-STUDIO\src\video-engine\dialects.ts`
- `d:\repos\VidTSX-STUDIO\src\video-engine\providers\local-sd-video-provider.ts`
- `d:\repos\VidTSX-STUDIO\src\local-video-engine\types.ts`
- `d:\repos\VidTSX-STUDIO\src\main\services\video-studio-save.ts`
- `d:\repos\VidTSX-STUDIO\src\main\services\library\generate-video-asset.ts`
- `d:\repos\VidTSX-STUDIO\src\main\services\media\video-edit.ts`
- `d:\repos\VidTSX-STUDIO\src\main\services\agents\tools\generate-video.ts`
- `d:\repos\VidTSX-STUDIO\src\features\image-studio\components\ControlPanel.tsx`
- `d:\repos\VidTSX-STUDIO\docs\video-providers-plan.md`
- On `main` only: `src/main/services/agents/tools/join-clips.ts`
