# VidTSX Studio: audit of the wording users see (2026-12-11)

Taken at main 50be09c7. Not covered: the Studio feedback feature merged on 2026-12-12 (ec0f94a6). Line numbers drift; search by the quoted text.
Tags: [1] reveals internals · [2] sounds AI-written / over-explained · [3] too technical · [4] raw error reaches the screen.
Paths are under src/ unless noted.

## 0. The patterns (fix these and most of the list goes away)

1. **Raw errors.** 202 places in 74 IPC handler files (counted 2026-12-12) end in `error: err instanceof Error ? err.message : '...'`, and 125 places in renderer and features print `err.message` / `res.error` unchanged. So ffmpeg/ffprobe stderr, exit codes, paths, Chromium ERR_ codes and Python tracebacks reach the screen. Only updater (`main/services/updater/update-error-text.ts`), local LLM (`local-model-messages.ts`), render-queue fixed messages and door handlers map errors to plain text. The fix is one central "error to plain message" mapper. Log the detail, show one plain line.
2. **Tool and library names in labels.** whisper.cpp, sd-cli, stable-diffusion.cpp, ffmpeg, ffprobe, Remotion, Chromium, ANGLE/SwiftShader/EGL, Python + PyTorch, CUDA/Vulkan builds, Hugging Face, Tone.js, GlitchTip, BtbN, e5-small, "Claude CLI", Jev / Microsoft-Decision-1.
3. **Internal code words.** "the door", "Studio agent", "preview server", "module server", "master lane", "shot gate", "span plan", "worker", "bundling", "the builder", "Outside: caller", "artifact", "vectors", "rerank", "knobs", "keyterms", "manglings", "brand tokens", "kit theme token", "composition root", "src prop", "release pass".
4. **File names and ids on screen.** PRESET.md, preset.json, project.json, brand.json, original.tsx, `packs/` folder, raw provider / agent / shot / pack / project ids, tool ids like `run_auto_cut`, sha256 hashes, key ids, folder paths in tooltips.
5. **AI-style writing.** Em-dash chains (about 110 in studio/ alone), "Never X, Y or Z" / "nothing ever leaves your machine" reassurance, triplets, and paragraphs that explain how it works where one line would do.
6. **Personal leak.** LearnWithHasan / "learn with Hassan" is used as the example text shown to every user (MemoryDialog, MemoryEntryForm, BrandVocabularyField placeholder).

---

## 1. Privacy, consent, safety (closest to your example)

- renderer/components/CrashReportingPrompt.tsx:63-65: "...our own self-hosted error tracker (GlitchTip). Never your prompts, files, transcripts or API keys, and file paths are anonymized..." [1,2,3]
- renderer/components/SettingsModal/rows/CrashReportingRow.tsx:20-23: same copy, longer, plus "Reports contain stack traces..." [1,2,3]
- CrashReportingRow.tsx:27-28: "this build was compiled without a crash-reporting endpoint" [1,3]
- SettingsModal/rows/NewsRow.tsx:35-37: "fetches a small static file from vidtsx.com... Nothing about you is sent. Turning this off stops the fetch entirely." [2]
- features/ai-models/components/AiRuntimeRow.tsx:21-24 (tooltip): "Python + PyTorch... Downloaded once from cdn.vidtsx.com... Licences: PSF-2.0 (CPython), BSD-3-Clause (PyTorch), NVIDIA EULA..." [1,2]
- features/ai-models/components/ContentSafetyContent.tsx:56-61, 85-93, 99-101, 115-117: long reassurance paragraphs, "curated multilingual blocklist (N terms)", "on-device NSFW classifier (Apache-2.0)", "creators swear, and the gate only cares...", "Model: file · sha256 ... counters are never uploaded" [1,2,3]
- features/ai-models/components/providers/ProvidersContent.tsx:44-45, 74-75: "Keys are stored encrypted on this machine and sent only to the provider itself" / "it never signs in for you" [2]
- features/ai-models/components/overview/RuntimesTable.tsx:24: "Nothing runs until you click, and each one can be removed here." [2]
- features/asset-library/components/DescribeConsentDialog.tsx:40-46: shows the raw provider id, and "descriptions you type yourself never leave your machine" [1,2]
- renderer/components/memory/MemoryDialog.tsx:141-143: "Nothing is remembered unless you add it yourself..." [2]
- main/services/content-safety/image-safety.ts:145,156,165; video-safety.ts:133,138; input-media.ts:33,43,48: "...blocked (fail-closed): <raw ffmpeg error>", "inference failed", "Input video too large (N bytes > M cap)" [1,3,4]
- content-safety/image-safety.ts:42: "integrity check failed (abc123… ≠ recorded def456…)" [1,3]

## 2. Personal / brand leak
- renderer/components/memory/MemoryDialog.tsx:188: 'e.g. "LearnWithHasan", not "learn with Hassan."'
- renderer/components/memory/MemoryEntryForm.tsx:57, 77: "e.g. LearnWithHasan", "e.g. learn with Hassan, LearnWithHassan"
- features/asset-library/components/BrandVocabularyField.tsx:40 (placeholder): "LearnWithHasan = learn with hassan"

## 3. Settings
- rows/GpuBackendDefaultRow.tsx:20-26: "Default GPU backend", "Chromium GL backend used during render... WebGL... render modal" [1,3]
- shared/components/RenderSettingsModal.tsx:70-80: "ANGLE (Direct3D 11)", "ANGLE (EGL)", "SwiftShader", "slower than swangle", "NVENC/QSV/AMF/VideoToolbox... fall back to CPU silently" [1,3]
- RenderSettingsModal.tsx:375: "Your composition root must not set a background color." [3]
- rows/HardwareAccelerationDefaultRow.tsx:23-25: encoder brand names, "big speed win", "render modal" [1,3]
- rows/CpuUsageDefaultRow.tsx:28: "render settings modal" [3]
- rows/RenderTimeoutRow.tsx:41-45: "Max seconds Remotion waits... heavy WebGL/Three.js compositions" [1,3]
- rows/ProxyGpuEncoderRow.tsx:93, 103-106, 115-116: "full ffmpeg build (GPL, from BtbN)", "preview proxies", raw encoder id + first 120 chars of the raw error; :33-82 "ffmpeg download failed" and raw err.message [1,3,4]
- rows/OutsideAccessRow.tsx:45, 93: "listening on 127.0.0.1:port", "Made when you first turn the door on", '"Authorization: Bearer <token>"' [1,3]
- renderer/hooks/useOutsideAccess.ts:46: "Could not change the door." [1]
- rows/OwnCommandsRow.tsx:34, 37: "Let them run...", "Commands run with no shell..." [2,3]
- rows/LibrarySearchRow.tsx:12, 33-40: "multilingual-e5-small", "Smart + AI rerank... top 20... one logged call per search; the assistant never reranks", "vectors n / n ready" (text from shared/library-search-text.ts:20-23, 53-61) [1,2,3]
- rows/DecisionsRow.tsx:22-23, 50-52, 127-132: "Calibrated yes / no... decide, verify and route steps... TypeSafe Jev or Microsoft-Decision-1 on OpenRouter", raw "OpenRouter model" field [1,2,3]
- shared/decisions-view.ts:92, 97, 101: "uncalibrated answer", "without a network call", "none available" for a Local option that does not exist [1,3]
- SettingsModal/UpdateSection.tsx:71, 110: raw updater error / unsupportedReason [4]
- main/services/updater/update-error-text.ts:14: "No published release was found for this build channel." [3]

## 4. Dialogs, notifications, app shell
- renderer/components/UpdateInstallConfirm.tsx:57, 82-85: raw res.error in the toast; long edge-case paragraph that mentions "the builder" [2,4]
- main/services/background/quit-guard.ts:35-51: the same long paragraph in the native quit dialog [2]
- main/services/background/index.ts:154: "...from its icon in the tray, by the clock." [2]
- renderer/components/AiRuntimeInstallDialog.tsx:47: "a separate Python + PyTorch download kept in the app data folder..." [1,2]
- renderer/components/Sidebar.tsx:41 "TSX" nav label; artifact-viewers/ActionBar.tsx:16 "Open in TSX"; home ContinueCard.tsx:17,47 "TSX" chip [3]
- renderer/components/fields/LlmModelPickerField.tsx:21: "App default (ignore the binding)" [3]
- renderer/components/AiUsageByAgent.tsx:55, 62: raw agentId as the agent name [1]
- renderer/components/artifact-viewers/JobViewer.tsx:73-75: "The finished video is artifact {id}" [1]

## 5. Agent chat (renderer + Studio assistant)
- renderer/components/agents/AgentChat.tsx:177-178: "This provider cannot run tools... Pick a Claude, MiniMax, OpenRouter, Z.AI or Kimi provider" [3]
- renderer/components/agent-chat/AgentMessageRow.tsx:53 and features/studio/.../AgentMessageRow.tsx:83: raw snake_case tool id when no label exists; event-folding.ts:32 "Reading the node catalogue" [1]
- renderer/hooks/agents/useAgentRun.ts:170 and studio useStudioAgent.ts:277: err.message shown as the agent's reply [4]
- studio AgentPanel.tsx:172, 180-181, 192-194: "Learned from section added to its PRESET.md", "N memories retired", "Long session — the next turn carries roughly N% of the assistant's context... kept on disk" [1,2,3]
- studio services/provider-options.ts:33: "{providerId} (unavailable — agent uses the app default)" [1]
- memory/MemoryDialog.tsx:160, 209: "Imperatives the assistant obeys", "Durable facts that set context" [2,3]

## 6. Home
- features/home/components/StartTiles.tsx:13-18: "New Studio project — footage, cuts, captions, shots", "TSX composition from a prompt or a template", "Chain tools and agents into a graph", "Cloud video models with your own keys" [2,3]
- home/components/StatusStrip.tsx:41, 45-50, 71, 80: "AI runtime", "The optional local runtime (background removal, 3D)", "Whisper" cell [1,3]
- home/components/HomeScreen.tsx:54 (via useHomeSummary.ts:31,34): "Failed to read the Home summary" or raw err.message [1,4]

## 7. Assets screen
- AssetToolbar.tsx:99, 113, 152: "injected into generated shots", "style knobs and instructions the Studio assistant follows per kind of video", "you review every move" [1,2,3]
- AssetLibraryScreen.tsx:189: "...is selected. Describe and Organize need one." [2]
- DescribeNote.tsx:25-27: "...make the Studio agent pick the right asset — write them by hand here, or..." [1,2]
- AssetDetailsPanel.tsx:132-139: "The Studio agent reads this... specific beats generic", "Not indexed yet" [1,2]
- services/sound-fields.ts:30-52: "dBTP · true peak", "dBFS · sample peak", "no LUFS reading" [3]
- AudioPreview.tsx:25, TilePlayButton.tsx:17: "preview server isn't running" [1]
- AssetTile.tsx:146, AssetContextMenu.tsx:62, hooks/useAssetClipboard.ts:22: "Copy URL (paste as src)", "paste into a `src` prop" [1,3]
- SmartSearchMarker.tsx:19: "Smart (auto) — words + meaning · vectors 51 / 51 ready" [1,3]
- OrganizeDialog.tsx:66, 98-101, 111-112, 116: cute line, "referenced... break that session", "discarded as unusable (unknown file, name collision, or no change)", raw error [1,2,3,4]
- AssetGrid.tsx:74, useAssetLibrary.ts:52,72; useAssetActions.ts:23-67: raw errors, "Failed to resolve assets dir" [1,4]
- BrandsDialog.tsx:83-84; BrandForm.tsx:23, 125, 185, 201: "injected into every generated shot", "kit theme token `accent`", "success, warning, danger, muted, surface, line", "comma-separated library paths — used by shots once media-in-shots lands" (roadmap leak), "injected into every shot prompt" [1,2,3]
- BrandVocabularyField.tsx:28, 46-47: "`Term = mangling, mangling`", "Sent to the transcription engine as keyterms; manglings are corrected..." [1,3]
- PresetsDialog.tsx:51, 89-91, 144: "PRESET.md", "the playbook... the style knobs", raw step ids "transcribe → auto_cut → editorial → shots" [1,2]
- PresetForm.tsx:21, 154, 175-176, 198-202: config grammar "transcribe[:engine], auto_cut[:light|normal|aggressive]...", "the brand itself is never changed", "the first 12,000 ride every turn" [1,2,3]
- PresetCutFields.tsx:72, 93-94, 128-130: raw fileError, "Knobs left at the base's value are not stored", "Set by hand in preset.json" [1,2,3,4]

## 8. Transcription screen
- TranscriptionScreen.tsx:160, 181: "Local · Whisper", "Whisper is not installed..." [1] (fine if "Whisper" is the name you want users to see)
- TranscriptionScreen.tsx:389: raw phase name ("Parsing") [3]
- TranscriptionScreen.tsx:400 via useTranscription.ts:93,105,324,328,402: raw errors, "Failed to check Whisper status" [4]
- TranscriptViewer.tsx:70, 76: raw language code (en / auto / unknown), "Segments" [3]

## 9. Render queue
- contexts/RenderQueueContext.tsx:161-210: "The render queue refused that request", every failure ends "See the log for details." (no log is shown), raw res.error [1,2,4]
- RenderItem.tsx:285: job.error raw in a red mono box [4]
- RenderItem.tsx:107, RenderItemDetails.tsx:163: "Bundling…" [1]
- RenderItem.tsx:170 + services/job-labels.ts:61-62: "Light"/"Heavy" chip, "Light jobs (stills) run beside the renders, with their own limit" [1,3]
- job-labels.ts:9-13, 38; CommandApprovalPrompt.tsx:86: "Outside: {caller}", "An outside caller", "Waiting for a free place (renders at once)" [1,2,3]
- RenderItemDetails.tsx:86-130: "GPU backend", "HW encoding", raw encoder (h264_nvenc), "CRF 18", "Alpha" [3]
- sync-check.ts:78, 91 / RenderItem.tsx:247: "Offset +0.2 ms · drift −2.8 ms... 16 of 16 probes confident" [3]; useExportSyncCheck.ts:44 raw error [4]
- CommandApprovalPrompt.tsx:93-98: "After a yes, only this exact command... Unanswered, it fails at {time}", "Nothing was approved." [2]
- main/services/render-queue/plain-render-error.ts:19-28: "ffmpeg could not make the video: <raw ffmpeg line>" [1,4]
- main/services/remotion-offthread-retry.ts:70-76: "Remotion could not keep a source frame in memory... re-encode with (ffmpeg -g 30 -bf 0)" + raw message [1,2,3,4]
- main/services/render-stall-guard.ts:38-40: "...the renderer or its video encoder stopped responding..." [1,2]
- main/services/render-queue/run-render-job.ts:36: "Tone.js sound is not available for TSX sent through outside access" [1]

## 10. Studio editor
Pattern: about 110 em-dash chains in tooltips and hints.
- EditorShell.tsx:1241: "Could not save project.json: {raw}. ...another program (antivirus, sync, backup) may be holding the file." [1,2,4]
- EditorShell.tsx:186, 239-257, 1107: "Media relinked — caches and transcript preserved", "Adopted shot X from disk", "{shotId}: {raw error}", raw export error [1,3,4]
- EditorShell.tsx:1137, 1527, 1543, 1560, 1580: "— Ctrl+Z undoes the whole apply" ×5 [2]
- services/gpu-proxy-offer.ts:68-83 + GpuProxyOfferCard.tsx:20-31: "4K preview proxies take about 91 s per minute... The GPU encoder is a one-time N MB download (full ffmpeg, {licence})" [1,3]; useGpuProxyOffer.ts:120 "ffmpeg download failed" [1,4]
- MediaThumbnail.tsx:59, 100: "Building the preview proxy", "verified by content hash" [3]
- AssetHoverActions.tsx:74: "Remove from project — asks first, the asset is on the timeline (file is not deleted)" [2]
- ProjectCard.tsx:61-88: proxies / waveforms / "derived files" cache tooltips [3]
- ProjectBrowser.tsx:113-114: "the project references it in place" [2]
- ExportDialog.tsx:187, 238, 243-254: "No draft of this project has been measured yet...", "Copies N % ... composites shots over another N %", raw unavailableReason; shared/studio/export-engines.ts:53-54 "Fastest" text [2,3,4]
- ExportOutputSection.tsx:91-113: "Draft from the preview proxies... 540p preview copies", "4K · HEVC · 60 fps... Decoding the source is the cost" [2,3]
- ExportPackageDialog.tsx:31-35, 161-163, 194-195, 302-317: "brand tokens. Proxies, waveforms and renders never travel", "720p stand-ins for review hand-offs", "proxy / no proxy / relink" badges [2,3]
- ImportPackageDialog.tsx:35, 312-313; ImportPresetOffer.tsx:34; ImportReportCards.tsx:35-169: "brand.json", "knobs and PRESET.md", "passed the Studio gate", "the exporter's machine proves nothing", raw pack id, "Kit X pinned", raw shot.error [1,2,3,4]
- ImportShotPanel.tsx:27, 87; ShotsPanel.tsx:97: "One AI pass inlines the unsupported imports... original.tsx", ".tsx composition" [1,3]
- ShotClipSection.tsx:71-72, 153, 166-167, 236: "missing from the registry", "Copy shot id (what the assistant's tools take)", "Regenerate re-bakes", "no anchor" [1,2,3]
- ShotMediaSection.tsx:29, 89: "Media (the shot's `assets` prop)", "A key is letters, digits, _ or $" [1,3]
- ShotErrorBoundary.tsx:85-86 via useShotModuleLoader.ts:106,111: "Shot module has no component default export" [4]
- CaptionsPanel.tsx:151-186, TransitionsPanel.tsx:204: raw template id, "master lane", "re-derive on every edit — nothing is baked", "assets root's `packs/` folder" [1,2,3]
- TranscriptSection.tsx:139-140, 214-244: "AssemblyAI... local Whisper", "measured word timestamps · fillers tidied by the engine · N keyterms primed" [1,2,3]
- VocabularyProposalCard.tsx:73: "The transcriber is primed... manglings" [2,3]
- AutoCutRunner.tsx:44-61, 106; useAutoCut.ts:78: raw knob keys "internalGap 0.35 · fricZcr", "the planner found no removable silence" [1,3]
- shared/studio/cut-style-labels.ts:21-28 (ProjectCutStyleFields + preset editor): "Fricative ZCR — Zero crossings per second", "Decay margin... noise floor", "Onset reach" [3]
- ProjectCutStyleFields.tsx:55-57: long "where to change this" paragraph [2]
- useTextEdit.ts:92-118: "sits inside the pads of the words", "no audio envelope", raw cut-style error [3,4]
- CutQaReadout.tsx:23-58 + shared/studio/cut-qa.ts:162-174 + cut-qa-flags.ts:54-78: "15 dB over the room tone", "Hard entries 0 of 37 joins · tails on a release 178 of 200 landings", "Unchecked by QA: hard entry +15.9 dB" [3]
- ReviewInsertSection.tsx:118, 163; EditorShell.tsx:843: "lands on its own lane", "its anchor is no longer on the timeline" [1,3]
- PresetUpdateCard.tsx:62, 90-92; StylePromotionCard.tsx:40-41: "no summary model was available", "No knob changes proposed", "the learned rule retires from memory" [1,2,3]
- NotesPanel.tsx:88-89: "Notes are Markdown files in the project's `notes` folder — plans, import reports, QA passes." [1,2]
- ScriptPanel.tsx:38-50: "its names prime the transcription engine", "first 1,500 characters reach the assistant every turn" [1,2]
- FilterSection.tsx:146, timeline/TimelineClip.tsx:123: "the clip plays plain until the track lands" [3]
- timeline/TimelineToolbar.tsx:96, 116: "master lane", "Ripple all tracks — cutting or trimming the master lane slides every unlocked track..." [1,2]

## 11. Player / Motion preview / Creator
- player/components/IsolatedPreview.tsx:288-356, 591-610: "Preview Error" + raw error (Chromium ERR_ codes), "The composition may be running heavy computation" [1,3,4]
- player/hooks/useComponentLoader.ts:92-160: "Module import timed out", "Unknown transpilation error" [3,4]
- motion/services/build-panel-view.ts:36-72 + BuildProgressPanel.tsx:104-116: "12.4k tokens out", tooltip with cache read/write and API turns, "4 checks (last failed)" + compiler error, "loop seam: jump", "frames pure / frames differ" [1,3,4]
- motion/services/creator-jobs.ts:96, 118: "Build failed: {raw}", 'Saved X into Studio project "{id}"' [1,4]
- motion/components/BuildStills.tsx:22: "after its first passing check" [3]
- motion/components/MotionPreviewPanel.tsx:208, 249, 305, 391-453: a Debug tab for every user with raw model output, "{model} — {ms}ms", raw compile error [1,3,4]
- motion/services/edit-job-request.ts:81-83: "Fix with AI: <raw error line>" [4]
- main/services/tsx-builder/build-run-guard.ts:124-128 + tsx-build-job.ts:184-191: "Stopped at the 120k output-token cap", "The builder stopped without calling finish." [1,3,4]

## 12. Video Studio
- VideoControlPanel.tsx:285, 309-311; VideoJobCard.tsx:112-178; VideoGallery.tsx:176; useVideoGeneration.ts:43: raw provider errors; "cannot host reference videos" [3,4]
- DeleteFolderDialog.tsx:345, VideoCard.tsx:236: "Move to Root" [3]

## 13. AI Models screen
- local/SdCliRuntimeChip.tsx:17 "sd-cli"; services/engine-row.ts:39, 65, 82-83: "stable-diffusion.cpp", "Use the Vulkan build", "replace the CUDA 12 build" [1,3]
- ModelSetupDialog.tsx:8-10, 100-102: "needs clip_l + t5xxl + VAE", "Qwen3.5 9B + VAE + tokenizer", "uses `-m`" [1,3]
- services/model-row-labels.ts:36, 74: "CPU offload" badge, "Missing clip_l:" (friendly labels exist at :88 but are not used) [1,3]
- ImageModelsContent.tsx:126, 136; TierChip.tsx:14: "the Fits badge is the verdict for this machine", raw family · id [1,2]
- services/recommended-caption.ts:2, CatalogModelRow.tsx:51: "Tested marks a model a release pass generated a clip from" (garbled), "during the release pass of..." [1,2]
- providers/ModelCatalogSection.tsx:108; ModelCatalogCard.tsx:225-226: "providerId · dialect · model.id", "Request dialect — the API family whose request body..." [1,3]
- AudioTabContent.tsx:61-152: "whisper.cpp", "Every Whisper size whisper.cpp ships" [1]
- local/AiRuntimeChip.tsx:34, 72: "Python + PyTorch · variants on Overview" [1,2]
- AiRuntimeRow.tsx:136, 156: "torch {version}" [1]
- overview/RuntimeRow.tsx:43-85: release tag, "bundled build", Remove tooltip "Deletes {raw folder}" [1]
- PythonModelRow.tsx:58: "Runs on the downloadable AI runtime — install it from the System tab" (tab now called Overview) [1]
- ThreeDModelsContent.tsx:82-84: "weights download from the original Hugging Face repos", "in this build" [1]
- providers/ProvidersContent.tsx:66; DecisionsProvidersSection.tsx:60; services/decision-providers.ts:26-51: "Calibrated yes / no", "Microsoft-Decision-1", "Jev did not answer in time" [1,2,3]
- providers/SubscriptionsSection.tsx:41-42: "Each image is a full Codex turn on the plan's limits" [1]
- LlmSubscriptionRow.tsx:68, LlmKeyRow.tsx:145, LlmProviderRow.tsx:166, ProviderKeyRow.tsx:78: raw test errors [4]
- shared/model-library/fit.ts:201-220: "VRAM limit... CPU offload", "will offload to CPU/RAM" [3]

## 14. Image Studio / 3D Studio
- image-studio/services/auto-memory-notice.ts:13-15: "ran the text encoder on the CPU", "decoded the image in tiles" [3]
- image-studio ControlPanel.tsx:457-460, RemoveBackgroundStatus.tsx:30: raw errors/worker text, "Preparing runtime" [1,4]
- BulkControlPanel.tsx:136-269: "Import JSON Format", "A JSON array of prompt strings", "Failed to parse JSON" [3]
- AdvancedParamsSection.tsx:41: "· set for this request" [3]
- threed-studio ModelLightbox.tsx:71-83, ModelCard.tsx:95: "NeRF view 0", "TripoSR · 512³ · N verts / N faces" [1,3]
- threed-studio ControlPanel.tsx:129, 178; services/threed-request.ts:20-57: "mesh resolution", "512³ needs... VRAM", "AI runtime: GPU (CUDA)", stage names [1,3]

## 15. Agents / Flows
- agents/components/stage/Filmstrip.tsx:37: "{title} ({artifact.id})" [1]
- AgentDetailsDialog.tsx:65, 73; services/manifest-summary.ts:57, 114, 126: "it calls no tools", "Signed with key {keyId}", "tool-capable AI" [1,3]
- agents/hooks/useArtifactActions.ts:62, 106; useArtifactViewerData.ts:49: "That handoff failed.", "Frozen — review the flow on the canvas", "That artifact could not be opened." [1,3]
- flows/components/FlowDetailsDialog.tsx:57-91: raw source enum, "N nodes, N edges", "Frozen from {agentId} · session {id}", "Id: ..." [1,3]
- FlowProposalOverlay.tsx:65-95: node ids, config keys, "Node.sourceHandle → Node.targetHandle" (reads like a code diff) [1,3]
- FlowProjectCard.tsx:37, ExposeParamToggle.tsx:28, FlowsScreen.tsx:71, useFlowProposal.ts:44, BuilderPanel.tsx:118: raw source, "Param: {id}", "frozen flow... pending", "not installed with this build" [1]
- flows/templates/single-prompt-image.ts:6: "The hello-world flow." [3]
- shared/flows/topo-sort.ts:52: "Cycle detected — flows must be a directed acyclic graph." [3]
- main/services/agents/tools/decide-run.ts:37-106: "Band (act / escalate)", "p (run record)", "TypeSafe Jev", "uncalibrated" [3]
- main/services/agents/tools/caption-video.ts:157, join-clips.ts:162: "Bundling… N%" [1]
- main/services/agents/tools/input-video-file.ts:90, generate-text.ts:169: "Could not probe the clip: {raw}", "Brand summary unavailable: {raw}" [4]
- main/services/studio/agent-tools/video-tools.ts:103: "Submitted to {providerId} ({model})" [1]

## 16. Errors from the background code that reach the screen
- Studio import: main/services/studio/media-import.ts:114/238 gives "<file>: ffprobe exited with code 1: <stderr>"; studio-handlers.ts passes err.message at 25 sites [1,4]
- Same ffprobe throw in ffmpeg-run.ts:123, finishing.ts:91, passthrough-engine.ts:358, passthrough-probe.ts:55, sync-media.ts:48, proxy-concat.ts:39, frame-extractor.ts:73/237 [1,4]
- Whisper: whisper.ts:112, 162, 288, 328-329, 410-412: "please build whisper.cpp from source", "Missing required DLLs: whisper.dll, ggml.dll", stderr tails [1,3,4]
- Speech-to-text audio: stt/extract-audio.ts:79, transcription-engine/providers/wav-chunks.ts:60 [4]
- sd-cli: sdcli-install.ts:74, 105; local-image-engine/sd-cli-failure.ts:124-177: "build stable-diffusion.cpp from source", "binary or DLLs are missing or mismatched", "sd-cli exit code N", "moving CLIP/VAE to CPU" [1,2,3]
- Local video: video-engine/providers/local-video-retry.ts:33-36, 96-97: "weights offloaded, text encoder on the CPU, decoding in tiles (sampling runs again, sd-cli cannot keep...)" [1,2,3]
- local-sd-video-provider.ts:268 "Sampling done, decoding the frames"; family-param-schemas.ts:51-57 "FLUX runs guidance-distilled" [3]
- Python runtime: ai-runtime/install.ts:211-219 ("Runtime reports torch X, expected Y", "Starting Python for the first time (Windows scans new files...)"); preflight.ts:80-83 (registry path HKLM\...\LongPathsEnabled); local-python-engine/python-failure.ts:21-121 ("STATUS_NAME_TOO_LONG", "a DLL failed to load", "The worker exited with code N", "Please report this — every file a model needs should be downloaded up front", "See Details for the worker log") [1,2,3,4]
- system-runtimes.ts:68-129: rows named "whisper.cpp", "sd-cli", "GPU encoder (ffmpeg)"; "sd-cli is installing" [1]
- Downloads: download-manager/download-engine.ts:584-660: "HTTP 404", "ECONNRESET", "Too many redirects" [3,4]
- engine/utils.ts:40: getHumanReadableError returns the raw message for anything not 401/404/429 [4]
- Bundler: remotion-bundler.ts:224, 435-461: "Bundle CLI failed (exit N): <stderr>", "works in preview (via CDN)", up to 2000 chars of raw webpack output [1,3,4]
- Export: export-engines/finishing.ts:217-260 ("lost its colour tags in the mux"), passthrough-engine.ts:116-206 ("The span plan covers N frames"), shot-composite-engine.ts:119-120 ("3 copied, 2 composited, 4 rendered spans"), verify.ts:107 (pixel-diff report) [1,3]
- studio/shot-import.ts:98, shot-bundle-in-place.ts:65: "the bundled file still fails the shot gate" [1,3]
- Claude: claude-session.ts:13, 50, 148; claude-sign-in.ts:62-88; claude-provider.ts:60: "inside the Claude CLI", "The Claude Code program that ships with VidTSX", "Run `claude auth login`", "path is not absolute", "API key required when authMode is 'api-key'", "Session busy: a request is already in flight" [1,3,4]
- Codex / Antigravity: codex-cli.ts:206, 223; agy-cli.ts:150, 182: "codex produced no thread id (exit N, M events parsed)", temp folder paths [1,3]
- image-engine/image-engine.ts:167, 223: "is not initialized... (fail-closed)", "No active image provider. Call register() first." [1,3]
- Door: door-handlers.ts:33, 56; door/door-listen.ts:25; door-controller.ts:39: "Turn the door on", "The door could not start on port N", "no system keystore" [1,3]
- "Module server failed to start" / "Module server not available" / "Local asset server failed to start" (studio-caption/filter/transition/shot-module/module/tsx/studio handlers) [1]
- library/capture.ts:125, capture-script.ts:143: "Page failed to load: ERR_NAME_NOT_RESOLVED (-105)" [1,3]
- library/library-probe.ts:29, audio-normalize.ts:108: "ffprobe timed out", "ffmpeg timed out" [1]
- model-library-handlers.ts: error 'unsupported-category' [3]
- shared/studio/project-package-manifest.ts:42-188, pack-package.ts:207-244 (via studio-pack-package-handlers.ts:34): "manifest.json has no usable schemaVersion", "Bad or missing sha256", "manifest.kitVersion is not a version folder name", "no files[] list" [4]
- shared/agents/ids.ts:36: 'expected "<namespace>/<name>", each [a-z0-9-]' [4]

## Dev-only or not reachable (not counted)
Tools screen (VITE_FF_TOOLS), DecisionsTester, spike0-harness, the Files/Workspace screen (no feature flag, so unreachable), IsolatedPreview dev badge, the ExportDialog "Verify (dev)" option, shot-error-hint env var, the StudioScreen Coming Soon blurb, VideoPlayer/BundlePreview (not imported), Content Safety dev bypass, the LLMs/Embeddings/voice/custom-provider sections behind env flags. Clean them up if they are ever turned on.

## Checked and clean
Splash, tray menu, save/open dialog titles, preload, toasts in general, update chip, render queue limits, background toggles, Claude setup command, viewer empty states, shared Modal / ErrorBanner / ParamField.
