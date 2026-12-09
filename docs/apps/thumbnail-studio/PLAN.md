# Thumbnail Studio — the first VidTSX App

> Planned with Hasan 2026-10-23 → 2026-10-31. **Status: planning only, nothing built.**
> Target: VidTSX **2.1**.
>
> Thumbnail Studio is the first app on a new **Apps** page. The product reference is
> [pikzels.com](https://pikzels.com/) (prompt-to-thumbnail, Recreate, Edit, Persona,
> Style, Score, One-Click Fix, Titles). The **real spec** is Hasan's packaging pipeline
> in `D:\repos\claude-youtube-editor`:
>
> - `.claude/skills/packaging/SKILL.md` and its `references/` (thumbnail-clickability,
>   channel-calibration, thumbnail-generation)
> - `.claude/skills/thumbnail/SKILL.md` and `references/style-elements.md`
> - real runs: `videos/video-2/packaging/angles.md` (45 angles, all made and checked) and
>   `videos/video-10/packaging/IDEATION-PROMPT.md` + `thumbs/ideas/IDEAS.md`
>   (30 ideas, 10 style families × 3)
>
> Companion docs: `docs/video-providers-plan.md` (the provider registry this extends),
> `docs/CONTENT_SAFETY_DESIGN.md`, `docs/agents-plan.md`, `docs/flows-plan.md`,
> `docs/local-python-models-research.md` (the face-swap line, §8 below).

---

## 0. Decisions (locked 2026-10-31)

| # | Decision | Outcome |
|---|---|---|
| D1 | What an App is | Thumbnail Studio is one App on a new **Apps** page. 2.1 ships first-party apps only, built into VidTSX as feature modules. Installable third-party apps are a later idea, not a 2.1 goal. |
| D2 | Shared first | Each app brings only its own UI and workflow. Any capability it needs that another app, agent or flow could use is built as a **shared feature** (main service + IPC + agent/flow tool), never inside the app. Test: "could a second app want this?" → shared. |
| D3 | Tools hub | The Apps page **replaces** the hidden Tools hub (`VITE_FF_TOOLS`). Thumbnail Generator and Thumbnail Tester move into Thumbnail Studio. |
| D4 | Services | The AI Providers page gets a **Services** section. Services live in the same registry and key store as AI providers (`src/shared/providers/registry.ts`, safeStorage). First service: the **YouTube Data API v3 with the user's own key**. Key-based services only in 2.1; OAuth services later. |
| D5 | YouTube thumbnails | Downloading thumbnail images (`i.ytimg.com`) is part of the YouTube service. A pasted video link works for Recreate even without a key, because the thumbnail URL comes from the video id. |
| D6 | Face policy | **Allowed:** your own face (a persona, with a consent checkbox) in **newly generated** images, including Recreate, where the reference's person is replaced by you. **Refused:** putting a face onto an existing photo of a real person. The app has no face-swap operation. |
| D7 | Text in the picture | By default the image model draws the hook text into the picture (the pipeline's locked choice: it blends in better). For shortlisted ideas the text can become a **separate layer**, so wording variants keep every other pixel identical. |
| D8 | Pictures by default | Every idea card gets a picture automatically. Before starting, the app shows the estimated cost and time. The first pass uses a cheaper model that still accepts face references; full quality only for the shortlist. An **Ideas only** switch skips pictures. |
| D9 | Presets | Only **General (uncalibrated)** ships. Users build their own presets from their own input (a description, their channel, a Studio CSV) and pick them from a dropdown, with the default selected. |
| D10 | Brand vs preset | **Brand** = who you are: face photos (Persona), style references (Style), logo, fonts, colors. **Preset** = how you package: the rules for a niche or channel. Persona and Style live in the Brand kit so every screen can use them. |
| D11 | Scoring | Checks run against each idea's **declared intent** (hero, hook, emotion). Each check shows pass or flag with a fix action. **No predicted CTR anywhere**, at most a "checklist coverage" number labeled as exactly that. |
| D12 | Playbook as data | The checklists, element menu, prompt templates, mechanism library and check list ship as a versioned **data pack**, editable without an app release. |
| D13 | Face detection | Face detection on a single image is a shared capability, **low priority (phase B)**. The image-reading LLM covers the face checks until then. |
| D14 | Idea count | Default **30** ideas (range 10–50), as style families × variations (30 = 10 × 3). |

---

## 1. What we are building

A creator types a topic. Thumbnail Studio writes 30 distinct thumbnail ideas, makes a
picture for each, checks every picture, shows them all on one wall, and helps the creator
pick three title + thumbnail pairs for YouTube's built-in A/B/C test (Test & Compare).

Why not just copy Pikzels: Pikzels turns one prompt into one flat image, and its users'
recurring complaints are AI-looking output, weak likeness and frames that still need
fixing. Hasan's pipeline makes **bets** instead: each idea names the question it raises,
the emotion, the mechanism it adapts and its one hero, and every picture is checked against
that intent. That is what Thumbnail Studio productizes.

The pipeline, as the app runs it:

1. **Brief.** Topic; optionally the one concrete takeaway (the promise), audience, locked
   terms, what the video promotes, and what the video does **not** contain.
2. **Gates.** Topic reach (HIGH or NARROW: packaging can't fix a narrow topic) and the
   one-line promise, shown for a one-click confirm.
3. **References.** Outlier thumbnails (views ÷ that channel's median) and the mechanism
   each one uses.
4. **Ideas.** 30 cards as style families × variations.
5. **Pictures.** One per card, each checked; then the TV top-half view and the squint view.
6. **Shortlist → A/B/C.** Three pairs, one lever each.
7. **Refine.** "Letters are bets, numbers are dressings": edit or swap the text, don't
   re-roll a frame that is already right.
8. **Calibration** (phase B). The creator's own Studio CTR export re-ranks the rules.

---

## 2. What it builds on (audit 2026-10-23)

| Capability | Where | State |
|---|---|---|
| Image generation, 7 providers | `src/image-engine/` (`ImageOperation`: text-to-image, image-to-image, multi-reference) | Max reference images: fal (Nano Banana) 14, byteplus 14, openrouter 8, gemini-cli 3, codex-cli 3; local sd-cli has image-to-image only |
| LLM calls that can see images | `LLMRequest.images` (`src/engine/types.ts`), `window.api.llmGenerate` | Used by `describe-asset.ts` and the TSX builder; the `generate_text` agent/flow tool has **no image input** |
| Background removal | rembg in the Python runtime (`REMBG_*` IPC) | Works on single images |
| Face detection and matting | `src/analysis-engine/` (YuNet, face mesh, MODNet; ONNX in a utility process) | **Only reachable as Studio video jobs**, no single-image IPC |
| Still frames from a composition | `src/main/services/tsx-builder/build-stills.ts` (`prepareBuildRender`, `renderPreparedFrames`, png/jpeg) | **Not user-facing**; the render queue makes video files only |
| Templates | `src/shared/templates/`, `src/main/services/templates/` (text, image, color controls; formats) | Output is video |
| Brand kit | `StudioBrand` in `src/shared/types/asset-library.ts`, `src/main/services/library/brand-store.ts` | Palette, fonts, logo refs, style notes, vocabulary; **no face photos or style references** |
| Saved reference images | `REF_IMAGE_*` IPC, `src/shared/components/ReferenceImageLibrary.tsx` | Usable as the picker UI for persona photos |
| Tools hub | `src/features/tools/` | Hidden unless `VITE_FF_TOOLS=1` |
| — Thumbnail Generator | `ThumbnailGeneratorScreen.tsx`, `src/shared/prompts/thumbnail-system-prompt.ts` | The prompt hard-codes a face: "A young Middle Eastern male creator/developer" (line 45) |
| — Thumbnail Tester | `src/features/tools/components/thumbnail-tester/` | Mock home/search/sidebar feeds + the real youtube.com in a `<webview>` |
| Built-in flow `vidtsx/thumbnail` | `resources/flows/vidtsx/thumbnail/flow.json` | Signed; the Motion Post agent calls it via `run_flow` |
| Agent/flow tool registry | `src/main/services/agents/tools/registry-core.ts` | **Tool ids are append-only**: choose names carefully |
| Pack system | `src/shared/studio/pack-package.ts` (`PACK_KINDS`) | "Adding a kind is adding a spec" |
| Content safety | `src/main/services/content-safety/` | The image engine refuses to run without the guard; inputs and outputs are checked |

**Missing entirely:** masks/inpainting, an upscaler, user-facing still export, single-image
face analysis, anything YouTube, title generation, scoring.

---

## 3. Architecture

### 3.1 The Apps page and the app contract

- **Catalog (data only):** `src/shared/apps/catalog.ts` lists `AppManifest
  { id, name, description, icon, flag }`. Thumbnail Studio is the first entry.
- **Apps page:** a new feature module `src/features/apps/` shows the catalog as cards. It
  opens an app with `vidtsx:navigate { screen: 'app:<id>' }` and imports no app code.
- **Each app is its own feature module:** `src/features/thumbnail-studio/` with
  `components/`, `hooks/`, `services/`, `types.ts`, `index.ts`. It never imports another
  feature or another app. It reaches VidTSX only through `src/shared/` and IPC (CLAUDE.md
  rules 1–3).
- **Shell wiring:** `src/renderer/App.tsx` maps `app:<id>` to the app's lazy screen. The shell
  is already the one place that knows every screen. `Sidebar.tsx` gets one **Apps** item;
  apps themselves get no sidebar items.
- **Flags:** `apps` (the page) plus one per app (`app-thumbnail-studio`) in
  `src/shared/feature-flags.ts`, as dev previews (`false`) until they ship.
- **App data:** a new `getAppDataDir(appId)` in `src/main/utils/paths.ts` →
  `<studio root>/apps/<appId>/`. The folder is the truth, as in the rest of the app.
- **Main side:** app-only services in `src/main/services/apps/thumbnail-studio/`, app-only IPC
  in `src/main/ipc/thumbnail-studio-handlers.ts` with `THUMB_STUDIO_*` channels. Everything
  else goes through the shared capabilities below.

Note: CLAUDE.md's "add the screen to `src/renderer/routes.tsx`" is out of date: that file is
an empty stub, and the real wiring is the `App.tsx` screens map, the Sidebar and the flag (§11).

### 3.2 Shared capabilities this app adds (D2)

Each one is reachable three ways: apps via IPC, agents and flows via the tool registry,
and (for connections) Settings via the Services section.

| # | Capability | What | Tool ids (append-only) | Other consumers | Phase |
|---|---|---|---|---|---|
| S1 | **Services + YouTube** | A `service` kind in the provider registry; a YouTube client in main (`src/main/services/youtube/`) with quota tracking and a ≤30-day cache (§7) | `youtube_search`, `youtube_channel_videos`, `youtube_video`, `youtube_outliers` | research agents, Studio packaging, future apps | 0 |
| S2 | **Still export** | IPC that renders one PNG/JPG frame of a composition (wraps `prepareBuildRender` + `renderPreparedFrames`), plus a YouTube-spec JPG encoder (≤2 MB) | `render_still` | Image Studio, the TSX Creator, social-post apps | 0 |
| S3 | **Images for text tools** | `generate_text` gets an `images` input port (`LlmGenerateRequest.images` already exists) | (extends `generate_text`) | every agent or flow that has to look at an image | 0 |
| S4 | **Persona and Style in the Brand kit** | `StudioBrand` gains persona photos (with a consent record) and style references; `get_brand` returns them | (extends `get_brand`) | Image Studio, video generation, the Studio assistant | 0 |
| S5 | **Presets store** | A generic named-preset store by kind (`<library root>/presets/<kind>/<id>.json`), a built-in default per kind, version numbers, and a shared `PresetSelect` dropdown | — | any app with user-tuned rules | 0 |
| S6 | **Playbook pack kind** | A new `PACK_KINDS` entry for packaging playbooks (§6.3) | — | packaging agents, future apps | 0 |
| S7 | **Image checks** | A service that runs checks on an image: pixel checks (brightness, saturation, spec, top-half crop, squint downscale) plus image-reading LLM checks from a check spec | `check_image` | scoring any image an agent or flow makes | A |
| S8 | **Batch image queue with estimates** | Queue many image jobs; estimate cost and time before starting from a per-model price/time table (user-editable, labeled "estimate"); fallback chain when a provider runs out of quota | — | Image Studio bulk generation, flows | A |
| S9 | **Single-image face detection** | IPC on `analysisEngine.faces` for one image: boxes, eyes, mouth | `detect_faces` | Image Studio, an avatar app | B |
| — | Upscaler | Real-ESRGAN, already planned in `docs/ai-runtime-implementation-plan.md` | `upscale_image` | everything that makes images | B |
| — | Region edit | A mask/inpaint operation in the image engine | (extends `generate_image`) | Image Studio | C |

### 3.3 What stays inside the app

- the session list, brief form and gate step
- the idea cards and the wall that shows them
- the pictures wall, with its TV and squint views
- the shortlist and the A/B/C builder
- the refine screen, including the text-layer editor
- the Preview step (the Thumbnail Tester, moved in)
- the thumbnail-specific prompt assembly that reads the playbook

### 3.4 Data model (folder as truth)

```
<studio root>/apps/thumbnail-studio/sessions/<session-id>/
  session.json        brief, gates, preset {id, version} snapshot, brand id, linked Studio project (B)
  references.json     reference video ids + the user's mechanism notes (no stored view counts, §7)
  rounds/<n>.json     the ideas of each round + the rejection memory fed to the next round
  pictures/<cardId>/<variant>.png + .json   sidecar: prompt, provider, model, seed, refs, checks
  sets.json           the A/B/C pairs and the lever each slot tests
  exports/            YouTube-spec JPGs + test-plan.md
```

Core types (in `src/features/thumbnail-studio/types.ts` unless shared):

- **Brief:** `topic`, `takeaway?`, `audience?`, `doesNotContain[]`, `lockedTerms[]`,
  `promotes?`
- **IdeaCard:** `id` (letter), `family`, `bet`, `question`, `emotion`, `expression`,
  `mechanismRef`, `hero`, `hook`, `hookAlts[2]`, `title`, `impliedExpectation`, `lever`,
  `honestyNote`, `textMode` (`baked` | `layer`), `status` (`kept` | `rejected` + reason)
- **PictureVariant:** `id` (e.g. `A2`, `A2-t1`), `tier` (`draft` | `final`), sidecar fields,
  `checks: CheckResult[]`
- **CheckResult:** `checkId`, `result` (`pass` | `flag` | `unknown`), `reason`, `fixAction?`
- **TestSet:** three `{ cardId, variantId, title, lever }` slots

---

## 4. The workflow

**Steps:** Sessions → Brief → Ideas → Pictures → Shortlist → A/B/C → Refine → Preview →
Export. Two shortcuts drop cards into the current session: **Recreate** (paste a link or drop
an image) and **Quick generate** (one prompt, Pikzels-style).

### 4.1 Brief and gates

- Only the topic is required. The preset dropdown (default **General**) and the brand
  dropdown sit on the same form, with the idea count (default 30) and the Ideas only switch.
- After the brief, one LLM call classifies topic reach and drafts the one-line promise. It
  is shown for a one-click confirm or edit and never blocks; the pipeline's rule is
  "three bets off a wrong promise is wasted work".
- Phase B: "Package this video" fills the brief from a linked Studio project's transcript.

### 4.2 Ideas

- **Families force breadth:** the LLM must return N families × M variations, never 30
  flavors of one frame. video-10's brief existed because results kept collapsing into one
  style.
- **Mechanism library:** families come from the playbook's mechanism library (seeded from
  Hasan's research: video-10's 10 families, video-2's cross-niche D set and AI-education
  E set), plus the session's references and the preset's levers. Each card cites its
  mechanism.
- **Rejection memory:** rejected cards and pictures, with their reasons, are stored per
  session. The next round's prompt includes them as "already tried — do not repeat"
  (video-10's table, as data).
- **Generation:** zod-validated JSON. For more than ~20 cards, chunk by family so the
  output stays within limits.
- **Honesty:** a card that breaks the brief's "does not contain" list is flagged before any
  picture is made.

### 4.3 Pictures

- **Prompt:** assembled from the card + the playbook's labeled brief template (reference
  roles → subject & action → setting & lighting → composition → text → style). The hook is
  spelled letter by letter, phrasing is positive, with the one allowed negation (no lettering
  inside sub-images), and the top-half layout and the hero's contrast are stated explicitly.
- **Reference images:** persona (identity) first, then logo, then style references, capped
  at the model's maximum (3 on the free CLI paths, 8–14 on fal / byteplus / openrouter). The
  prompt names each image's role ("Image 1 = identity, Image 2 = the logo").
- **Tiers (D8):**
  - **Draft** models accept references and are cheap or free: Nano Banana 2 (fal),
    gemini-cli, codex-cli.
  - **Final:** Nano Banana Pro (fal), GPT Image 2 (codex-cli), Seedream 4.5 (fal / byteplus).
  - Defaults come from whichever providers are connected; the preset can override them.
- **Estimate first (S8):** count × price per image (Hasan's notes: Nano Banana Pro on fal
  ≈ $0.15) and time (agy ≈ 20–25 s each, codex 1–2 min). Shown before starting.
- **Sidecar on every picture** (prompt, provider, model, seed, refs) so any picture can be
  made again.
- **Text-layer mode (D7):** the picture is made with no text. The hook is drawn by a TSX
  still composition using the Brand's fonts and exported through S2, so a wording variant
  re-exports only the text layer.

### 4.4 Recreate

1. Input: a pasted YouTube link (thumbnail via D5) or a dropped image.
2. The image-reading LLM writes a mechanism row (question, emotion, how it works, adaptation)
   plus a layout description.
3. That becomes a new card citing the reference. Its picture uses the reference as a layout
   reference plus the persona.
4. Rule: adapt the mechanism, never copy the picture. The reference's person is replaced
   (D6).

### 4.5 Edit, versions, titles

- **Edit with notes:** image-to-image on a picture with a multi-reference model, which
  creates a new variant. Pipeline lesson: an element added to a frame that is already right
  is better composited or edited than re-rolled (video-4 came back worse three times).
- **Versions** follow the pipeline: a new concept = a new letter; a refinement bumps the
  number (`A`, `A2`, `A2-t1`).
- **Titles:** every card carries one; "More titles" for a locked picture. Scored with the
  title checklist plus the pair rule: the hook combines with the title and doesn't restate it.

### 4.6 A/B/C sets and export

- Three pairs, **one lever per slot**, a title per slot. Test & Compare will not start
  without a title per variant (verified by Hasan in Studio, 2026-08-08).
- A text-only variant of a winning picture is a valid slot; layer mode makes it exact.
- The builder warns when two slots pull the same lever or reuse a sentence structure.
- **Export:** 16:9 JPGs, ≥1280×720, under 2 MB, plus `test-plan.md` (which lever each slot
  tests).

---

## 5. Scoring spec

Rules come from the playbook (§6.3); the preset can re-order or weight them.

| Id | Stage | Check | Method |
|---|---|---|---|
| C1 | Idea | The 9-point Title Checklist (concrete promise, magnet word, outcome-framed, no own-product names, barrier-drop where it fits, news hook only if real, specific noun, no negative framing, takeaway before mechanism) | text LLM |
| C2 | Idea | Raises a question, not just "shows the topic" | text LLM |
| C3 | Idea | Emotion named; expression chosen to match it | rule |
| C4 | Idea | Hook is 1–3 words and combines with the title instead of restating it | rule + text LLM |
| C5 | Idea | Honest against the brief's "does not contain" list | text LLM |
| R1 | Picture | Hook spelled exactly as intended | image LLM reads the text, compared as a string |
| R2 | Picture | One dominant hook; no stray lettering or brand marks | image LLM |
| R3 | Picture | Face reads as the persona | image LLM vs the persona photos |
| R4 | Picture | Expression is the one requested (e.g. no unrequested open-mouth shock) | image LLM |
| R5 | Picture | Hands sane: five fingers, no phantom hand | image LLM |
| R6 | Picture | Bright and saturated | pixel stats (thresholds from the preset) |
| R7 | Picture | Face big enough; eyes and hero in the upper half | image LLM until S9 lands, then face detection |
| R8 | Picture | TV test: the top half carries the hook and the hero | top-half crop → image LLM |
| R9 | Picture | Squint test: the first thing seen is the declared hero | downscale to ~200 px + blur → image LLM |
| R10 | Picture | Nothing without a job: every element is identity, hero, hook or setting | image LLM lists elements vs the card |
| R11 | Picture | On-theme and wholesome; no unrequested IP or brand | image LLM |
| R12 | Picture | 16:9, ≥1280×720, JPG under 2 MB | file checks |
| T1 | Set | Three different levers | rule |
| T2 | Set | A title per slot, with different sentence structures | rule + text LLM |
| T3 | Set | Not three flavors of one frame | image LLM over the three |

- **Output:** each check is pass / flag / unknown, with a one-line reason and a fix action
  (make again with a fix hint, edit with notes, switch to text layer). The summary is
  **checklist coverage** (passed ÷ applicable), labeled "not a CTR prediction".
- **Cost control:** the image-LLM picture checks are combined into one call per picture
  where possible; pixel and file checks always run, for free.
- **Calibration (phase B):** import the Studio CSV export (CTR is not in the API). The app
  derives the median and top quartile, tags each title's lever, and lets the preset re-rank
  the checklists. It never quotes a CTR target the user hasn't measured.
- **Validation corpus:** before phase A ships, run the checks over Hasan's already-checked
  sets in claude-youtube-editor (video-2's 45 with their recorded re-make reasons, video-10's
  30). The checks should flag what he flagged. That corpus contains his face and stays
  **local**: never copy it into this public repo.

---

## 6. Presets and the playbook

### 6.1 What a preset holds (kind `thumbnail-packaging`)

| Field | Example |
|---|---|
| niche, audience | "budget cooking for students", beginners |
| levers, ordered | number lead, barrier-drop, magnet word … |
| magnet words | Free / Unlimited (AI tools); Easy / 10-Minute (cooking) |
| banned framings | fear-bait, "X is DEAD", drama |
| look defaults | environment, accent color, text budget, default expression, banned expressions |
| checklist order and weights | from the playbook, re-ranked |
| picture tiers | draft and final model choices |
| calibration (optional) | CTR median, top quartile, source (CSV / channel scan), date |

### 6.2 Creating presets

1. **General (uncalibrated)** is built in and read-only. It holds the niche-agnostic rules:
   Aprilynne Alter's six notes (TV top-half, question/emotion, references, cut the excess,
   obvious hero, alternate texts), one dominant hook, big positive face, bright frames.
2. **Duplicate and edit:** a form over the General preset.
3. **From a description:** the user describes their channel in a sentence or two; the LLM
   fills the form; the user edits and saves.
4. **From my channel** (phase B): the YouTube service scans the channel's uploads and
   compares the top outliers with the flops, then proposes levers. Labeled
   **semi-calibrated**, because views ÷ median mixes reach and CTR.
5. **Calibrate with a Studio CSV** (phase B): real CTR, the strongest version.

- **Versioning:** a session stores the preset's id + version, so editing a preset later
  never silently changes old scores.
- **Hasan's own rules** become one preset on his machine, built from his data, never the
  shipped default.

### 6.3 The playbook pack (S6)

Contents, all taken from the claude-youtube-editor skills:

- the title and thumbnail checklists
- the element menu: environments, the four expression blocks (genuine-smile, calm-proud,
  curious-skeptical, ecstatic opt-in), text budgets, extras
- the labeled-brief prompt templates
- the picture-check list and the failure-mode → fix table
- the mechanism library

A playbook is versioned and swappable; presets reference a playbook version. Sharing
playbooks or presets as packs is phase C.

---

## 7. YouTube service spec (S1)

- **Key:** a Google Cloud API key with the YouTube Data API v3 enabled. The Test button
  makes a 1-unit `videos.list` call.
- **Quota** (Google's default allocation): 10,000 units per day for most endpoints, plus a
  **separate cap of about 100 `search.list` calls per day**. Costs: `search.list` 100 units,
  `videos.list` / `channels.list` / `playlistItems.list` 1 unit each (up to 50 items per
  call). Daily reset at midnight Pacific.
- **Endpoints used:**
  - `search.list`: a topic → video ids
  - `videos.list`: views, duration (to exclude Shorts), thumbnails
  - `channels.list`: subscriber count and the uploads playlist id
  - `playlistItems.list`: a channel's recent uploads
- **Outlier ratio** = a video's views ÷ the median views of its channel's recent long-form
  uploads (≥180 s; Shorts excluded), as in claude-youtube-editor's `tools/thumb_refs.py`.
- **Rough costs:** scanning one channel's 80 uploads ≈ 5 units; one topic outlier search of
  25 results with each channel's median ≈ 150–200 units plus one search call. Plenty for
  packaging. The Services row shows today's estimated usage.
- **Storage rule:** YouTube's developer policies require stored API data to be refreshed or
  deleted within 30 days. So the cache expires within 30 days, and sessions keep only video
  ids plus the user's own mechanism notes; counts and thumbnails are re-fetched when needed.
  **Read the current policy page in phase 0 before building the cache**: secondary sources
  disagree on the details.
- **Not available:** impression CTR. Hasan verified `impressionClickThroughRate` returns 400
  through the Analytics API, so calibration uses the Studio CSV.

---

## 8. Safety and the face policy (D6)

- **Persona creation** asks for a consent checkbox ("These photos are of me, or I have
  permission to use them"), stored with the date on the brand.
- **No face-swap operation exists.** Persona photos are used only as identity references in
  generation. This is enforced by product design, not by a classifier.
- The content-safety guard stays in front of every image call: the engine refuses to run
  without it, and inputs and outputs are checked.
- Consistent with `docs/local-python-models-research.md:138` (face swap out of scope on
  policy grounds). Recreate generates a new image; it never edits the reference photo.

---

## 9. Phases

### Phase 0: shared groundwork

**Build:**
- the Apps page, catalog and flags (§3.1)
- S1 Services section + YouTube service
- S2 still export
- S3 image input on `generate_text`
- S4 Persona/Style in the Brand kit with consent
- S5 presets store + `PresetSelect`
- S6 playbook pack kind + the General playbook content

**Exit:**
- every capability works from an agent or flow **before** any Thumbnail Studio UI exists
  (proves D2)
- unit tests for the new services
- `npm run check:types` at baseline

### Phase A: Thumbnail Studio, first release (2.1)

**Build:**
- the full workflow: sessions, brief + gates, ideation (families, rejection memory,
  mechanism library), pictures (draft/final tiers via S8), checks (S7, every C/R/T check
  except S9's improvement to R7)
- the pictures wall with TV and squint views
- shortlist → A/B/C builder, refine (edit with notes, text layer, versions), titles, Preview
  (Tester moved in), export
- Recreate, Quick generate
- retire the Tools hub (§10)

**Exit:**
- the checks flag what Hasan flagged on the validation corpus (§5)
- one real video packaged end to end in the app: topic → 30 ideas → pictures → A/B/C →
  export. Built and verified up to Hasan's step; he runs the final real-video test.

### Phase B: research and calibration

- outlier research UI (S1)
- Studio CSV calibration and "preset from my channel"
- "Package this video" from a Studio project: the transcript fills the brief; the existing
  face track picks the most expressive frames as persona references
- One-Click Fix from failed checks
- S9 face detection
- the upscaler

### Phase C

- region edit (mask/inpaint)
- sharing presets and playbooks as packs
- installable apps, if ever

---

## 10. Moving the existing pieces

- **Thumbnail Generator** → absorbed by ideation. `THUMBNAIL_SYSTEM_PROMPT`'s hard-coded face
  is replaced by the Brand's persona.
- **Thumbnail Tester** → the Preview step. It needs `webviewTag`, which `src/main/index.ts`
  already enables.
- **`vidtsx/thumbnail` flow** stays (the Motion Post agent calls it). Pointing it at the
  persona changes a signed built-in, so it must be re-signed.
- **Tools hub's other entries** (the AI testers, the built-in flows list): each one becomes
  an app, moves to the screen that owns its feature, or stays dev-only. Decide in phase 0.
  Then remove `ToolsHubScreen` and `VITE_FF_TOOLS`.

---

## 11. Doc changes this plan needs (when building, not now)

- **CLAUDE.md network rule:** add "connected services with the user's own keys, including
  their media (e.g. YouTube thumbnails)".
- **CLAUDE.md "Adding a new feature module" step 6:** replace `routes.tsx` with the real
  wiring (`App.tsx` screens map + Sidebar + feature flag), and add an "Adding an app"
  section (§3.1).
- **`docs/video-providers-plan.md`:** note the new `service` kind in the registry.

---

## 12. Risks and open details

- **Price and time estimates drift.** Keep the per-model table user-editable and label every
  number an estimate.
- **Image-LLM checks will sometimes flag wrongly.** Validate on the corpus first; always show
  the reason; let the user dismiss a flag.
- **Free CLI paths:** agy hits quota without warning (a reply of DONE with no image), both
  CLIs cap at 3 references and take no seed. S8 needs a fallback chain and must say which
  provider made each picture.
- **Aspect ratio on codex-cli:** VidTSX's provider offers 1536×1024 (3:2), so pictures need
  a 16:9 crop. claude-youtube-editor's driver got 1672×941 from the Codex CLI, so check
  whether native 16:9 is possible.
- **Model ids get renamed** (Google often). The model catalogs are already user-editable.
- **Draft-tier likeness is weaker.** R3 runs again on the final tier.
- **Large idea counts** can overflow one LLM response; chunk by family (§4.2).
- **YouTube storage rule** (§7): design the cache from the official policy page.
- **Public repo:** never commit face photos, another channel's numbers, or the validation
  corpus.

---

## 13. Sources

- claude-youtube-editor: `.claude/skills/packaging/` (SKILL.md, references/),
  `.claude/skills/thumbnail/` (SKILL.md, references/style-elements.md),
  `videos/video-2/packaging/angles.md`, `videos/video-10/packaging/IDEATION-PROMPT.md`,
  `videos/video-10/packaging/thumbs/ideas/IDEAS.md`, `tools/thumb_refs.py`
- Pikzels: <https://pikzels.com/>
- YouTube Data API quota costs: <https://developers.google.com/youtube/v3/determine_quota_cost>
- YouTube API Services developer policies: <https://developers.google.com/youtube/terms/developer-policies>
  and the compliance guide <https://developers.google.cn/youtube/terms/developer-policies-guide>
