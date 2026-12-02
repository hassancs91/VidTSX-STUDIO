# VidTSX Studio

**VidTSX Studio is a free Windows app that edits your talking-head videos with an AI assistant and makes motion graphics, images and video clips, all on your own computer with your own AI keys.**

**[⬇ Download for Windows](https://github.com/hassancs91/VidTSX-STUDIO/releases/latest)** &nbsp;·&nbsp; [All releases](https://github.com/hassancs91/VidTSX-STUDIO/releases) &nbsp;·&nbsp; [What's new in 1.5](docs/release-notes/1.5.0.md)

![The Studio editor: a talking-head clip with word-synced captions and a TSX shot on the video, the timeline below, and the editing assistant's summary in the chat on the right](docs/images/readme/studio.webp)

No account and no middleman servers. Bring your own API keys, or use the local models and the Claude subscription you already have. There is no telemetry by default; the one exception is [opt-in crash reporting](#crash-reporting-opt-in), which stays off until you turn it on. Your keys stay on your computer, encrypted with the Windows keystore (DPAPI) when available, and go only to the provider you choose.

## Download

Get the Windows installer (`VidTSX-Studio-Setup-x.y.z.exe`) from the **[latest release](https://github.com/hassancs91/VidTSX-STUDIO/releases/latest)**. The app updates itself after that.

> The installer is not code-signed yet, so Windows SmartScreen shows a warning the first time: choose **More info**, then **Run anyway**.
> Releases ship for Windows x64 only. On macOS or Linux you can build from source (see below).

## What's inside

The interface was redesigned for 1.5.

### 🎞️ Studio
An AI-assisted video editor for talking-head footage, long or short, horizontal or vertical.

- Import your clips (4K HEVC included — edits run on proxies), transcribe them (AssemblyAI, ElevenLabs or local whisper), and **Auto Cut** silences, retakes and fillers into a normal, hand-editable timeline (split, trim, ripple, undo).
- An editing **assistant** in the project: "Edit this video end to end" transcribes, cuts, proposes TSX shots and b-roll, turns captions on and queues the export. Every change arrives as a card in the chat that you accept or reject, and its shots land on the timeline as they finish.
- **Brands** (colours, fonts, vocabulary the transcriber is primed with), **editing presets** (a playbook per kind of video that learns from how you cut), word-synced **captions**, per-clip **transitions and filters** with packs you import by double-click or by dropping the file on the panel, and a `.vidtsx` project package for moving an edit between machines.
- Export with the Standard engine (every frame rendered through Remotion, exactly as previewed) or the Fast engine, which copies untouched footage straight from the source files and renders only the edited parts.

### 🪄 TSX Creator
Describe a video and get a working Remotion TSX composition with live preview.

- Two modes: **Prompt** (describe it) and **Templates** (ten ready-made compositions with a form instead of a prompt, including transparent overlays).
- Prompt runs the **TSX Builder**: it designs the picture, writes the code, renders frames, looks at them and improves the result before it hands it over. You pick how long it may work (Quick, Standard or Craft), with a cost estimate beside the choice. It draws in 2D, in 3D (three.js) and with physics, and the same builder makes the TSX shots in Studio and the compositions agents build.
- Works with **Claude (subscription or API key) and OpenRouter (300+ models)**, and you pick the model, not just the provider. More providers return in a future release.
- One build runs at a time and shows its progress and the frames it looked at. Later messages edit the open composition ("make the title bounce"), with AI error fixing and a props panel that turns your component's props into live-editable controls.
- Full Monaco code editor with auto-save and instant preview refresh.

### 🤖 Agents
Installable agents that take a brief to a finished result inside the app.

- Four built-ins: **Assistant**, **Motion Post** (a one-line brief to a rendered social video), **Web Designer**, and **Flow Builder**.
- Every agent works with your brands, files its outputs into the asset library, and logs what it spent. Drop a `.vidtsxagent` package onto the app to install more.

### 🔀 Flows
Node-based recipes you run yourself or hand to an agent.

- Six built-ins (a 30-second explainer, a product ad, a thumbnail, a frame strip, add an effect, an interior staging reel) and an editor for your own.
- Nodes for LLM calls, image, video and audio generation, transcription and agents; a run pauses for your input where the flow says so. `.vidtsxflow` packages import with a double-click or a drop onto the Flows page.

![The built-in "Interior staging reel" flow on the canvas: an uploaded room photo feeds three image steps, two video steps, and a join with a transition](docs/images/readme/flows.webp)

### 🖼️ Images
Text-to-image, image editing, reference-based generation, bulk generation, and background removal.

- **Local open-source models** — run SD 1.5 / SDXL / SD3 / FLUX (GGUF) fully on-device via `sd-cli`, which the app downloads on first use: a CUDA build for NVIDIA cards, a Vulkan build for every other GPU. The model library is folder-as-truth: download in-app or drop in your own files. VRAM fit-checks and automatic CPU offload are built in.
- **Cloud providers** — Fal, BytePlus ModelArk (Seedream), OpenRouter and Cloudflare Workers AI with your own key, plus the Google and OpenAI CLI subscriptions if you have them. Per-model parameters (steps, guidance, seed) where the model supports them.
- Pick the provider per generation; organize results in folders, search by prompt, reuse any image as an edit/reference input.

### 🎬 Videos
Generate clips from text, an image, or a reference video.

- **Cloud** — Seedance, Kling, Veo, Wan and Hailuo models on Fal, or Seedance on BytePlus ModelArk, with your own key, priced per clip before you run it.
- **Local** — Wan and LTX-2.3 models through the same on-device runtime as images, fully offline. The Wan models come with a few-step LoRA and default to three or four sampling steps. Local video is marked experimental in the app.
- Every generated clip is checked by the content-safety gate before it is filed.

### 🎙️ Transcribe
Transcribe any audio or video file.

- **Local** — whisper.cpp with any model you download in-app (tiny → large), fully offline.
- **Cloud** — AssemblyAI, ElevenLabs or OpenRouter (BYOK), including speaker detection on supported models.
- Export SRT, VTT, JSON, or plain text. Transcripts are saved as projects you can reopen.

### 🧊 3D
Turn an image into a 3D model with an optional local AI runtime, downloaded on first use and checked against your GPU before it starts.

### 📁 Assets, 📦 AI Models, 🎬 Queue
- **Assets** — one library for brands, editing presets, generated images, videos and audio, and everything the agents make. Search matches words and, once you download its local model in Settings, meaning; the Studio assistant and the TSX Builder search the same library.
- **AI Models** — provider keys, the local model library (images, video, whisper), the optional AI runtime, system/GPU detection, and a usage dashboard with cost per request. Every local model shows its license, and one under a conditional or non-commercial license asks you to confirm before its first download.
- **Queue** — render TSX compositions to MP4 locally through Remotion with a persistent job queue, progress tracking, and desktop notifications.

![AI Models, Image: the installed model and the recommended ones, each with a fit badge for this computer's GPU and its licence](docs/images/readme/ai-models.webp)

### In the code, not yet switched on
Text-based editing (edit the video by editing its transcript), the local LLM and embedding model tabs of AI Models, a local voice engine, a Tools screen (frame extractor, model testers), a custom OpenAI/Anthropic-compatible endpoint, and the MiniMax, Kimi, Z.AI, OpenAI and Gemini providers are built and hidden behind flags until they have had a proper testing pass.

## Requirements

- Windows 10/11 x64.
- For local image generation: a GPU is recommended. NVIDIA cards use the CUDA build of the engine, every other GPU the Vulkan build; CPU offload is automatic when VRAM is tight. Local video and 3D want more VRAM; the AI Models screen checks the fit before anything downloads.
- AI features need at least one provider key (or a Claude subscription) — except local image, video and 3D models and local whisper transcription, which run fully offline.

## Build from source

```bash
git clone https://github.com/hassancs91/VidTSX-STUDIO.git
cd VidTSX-STUDIO
npm install
npm run dev        # dev app with hot reload
npm run build:win  # Windows installer (dist/)
npm test           # unit tests
npm run check:types
```

Built with Electron + electron-vite, React 19, TypeScript (strict), Tailwind CSS 4, and Remotion 4. See [CONTRIBUTING.md](CONTRIBUTING.md) before opening a pull request and [SECURITY.md](SECURITY.md) to report a vulnerability.

## Launch-time network requests

On launch the app makes two plain GET requests, neither carrying any user data: an update check against this repo's GitHub releases, and a fetch of `vidtsx.com/app/feed.json` to show in-app announcements (dismissible; turn off entirely in **Settings → Privacy → Show news and announcements**). Beyond these, the app only reaches the network for AI providers you configure with your own keys and for first-use binary/model downloads.

## Crash reporting (opt-in)

The app can send crash and error reports to [Sentry](https://sentry.io) to help fix bugs — but only if you say yes. It is **off by default**: the app asks once on first launch, and you can change your answer anytime in **Settings → Privacy → Send crash reports**. Nothing is ever sent without that consent.

What a report contains: stack trace, app version, OS, and the module that logged the error. What it never contains: your prompts, project files, transcripts, or API keys. Filesystem paths are scrubbed of usernames before sending.

The reporting endpoint (DSN) is baked in at build time via the `VITE_SENTRY_DSN` environment variable. If you build from source without setting it — the default — crash reporting is compiled out entirely and the toggle shows as unavailable: the app cannot send anything, opt-in or not.

## License

VidTSX Studio is **free and source-available** under the
[Functional Source License, FSL-1.1-MIT](LICENSE.md) © Hasan Aboul Hasan.

In plain words: use it, modify it, fork it — including for commercial video
work — freely. The one thing you may not do is offer the software itself (or a
substantially similar product) as a competing product or service. **Each
release automatically becomes MIT open source two years after it ships**, so
everything here is permanently headed for full open source.

> Why not "open source"? FSL is not an OSI-approved license, so we don't use
> the term. It is [fair source](https://fair.io) — the same model used by
> Sentry and GitButler.

### A note on Remotion

VidTSX Studio is free, but the [Remotion](https://www.remotion.dev/) engine it
renders with has its own license: free for individuals and companies of up to
3 people; larger companies need a
[Remotion company license](https://www.remotion.dev/license). Remotion
licenses the *user* of the software, so this applies to you as the person
rendering videos, not just to us as developers.

<!-- lwh-footer -->

---

## 📘 The free book

This repo is one thing I built with AI. The book is the system underneath it.

**[Vibe Engineering Blocks](https://learnwithhasan.com/blocks/?utm_source=github&utm_medium=readme&utm_campaign=VidTSX-STUDIO&utm_content=footer)** is my free 74-page book.
47 building blocks for shipping real apps with AI. One block per page, each with the exact
prompt to hand your AI.

Built by **[Hasan Aboul Hasan](https://learnwithhasan.com/?utm_source=github&utm_medium=readme&utm_campaign=VidTSX-STUDIO&utm_content=footer)**. I build real products with AI and
write down exactly how.
[Guides](https://learnwithhasan.com/guides/?utm_source=github&utm_medium=readme&utm_campaign=VidTSX-STUDIO&utm_content=footer) &nbsp;·&nbsp;
[YouTube](https://www.youtube.com/@HasanAboulHasan) &nbsp;·&nbsp;
[Community](https://learnwithhasan.com/community/?utm_source=github&utm_medium=readme&utm_campaign=VidTSX-STUDIO&utm_content=footer)
