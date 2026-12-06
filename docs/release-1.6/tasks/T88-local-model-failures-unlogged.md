# T88: Local LLM and voice-model failures are not logged and show the engine's raw text

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (breaks the Error handling rule; the screens are hidden in release builds today)

## What is wrong
Found by review T05 (worker 16, 2026-12-06, real app on the Vagon T4, node-llama-cpp on Vulkan, sherpa-onnx 1.12.35).
1. **Local LLM:** loading a truncated GGUF answered "Failed to load model"; a missing one "Model file not found: C:\...\gemma-3-1b-it-Q8_0.gguf" (full path on the screen). Neither says what to do. `src/main/ipc/llm-local-handlers.ts` has no logger: the app log had no line for these failures, nor for the successful load and chat.
2. **Voice engine:** loading a speech-to-text or voice model that is not downloaded answered sherpa's "Please check your config!". A missing input file answered "Failed to read '<path>'". `src/main/ipc/audio-handlers.ts` logs none of the load, transcribe or generate failures.
3. **A failed load throws away the working model.** After a failed LLM load the model that was answering is gone ("No model loaded"); the same for a failed voice load ("No TTS model loaded"). Both engines unload first and load second.

## What a fix must achieve
Each failure is logged at warn with the model id and the engine's detail, and the user gets a plain message that says what to do ("This model file is incomplete. Download it again.", "This model isn't downloaded yet."), with no file path. Checking the model is downloaded happens before anything is unloaded, so a refused load keeps the current model.

## Done when
- [x] A test: a voice-model load for a model that is not downloaded answers a plain message, is logged, and keeps the loaded model
- [x] The expected-failure mark on "a failed load is logged with the model id and the engine detail" (`src/main/ipc/llm-local-handlers-review.test.ts`) is removed, and the test passes.
- [x] The expected-failure mark on "the answer is a plain message without a file path" (same file) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
New `src/main/services/local-model-messages.ts` holds the plain messages. `handleLocalLlmLoadModel` checks the model id and that the model is downloaded before the engine is touched, logs every load (info) and failure (warn, with the engine text), and answers plain messages; generate/chat failures are logged and answered plainly. `LlmLocalEngine.loadModel` loads the previous model again when the new one fails (two models rarely fit in VRAM side by side, so it still unloads first). The voice loads (`handleAudioSttLoadModel` / `handleAudioTtsLoadModel`) refuse an unknown or not-downloaded model before the engine is called; the engine now builds the new recognizer / voice before dropping the loaded one; transcribe failures are logged and answered plainly. Not unit-tested: the LLM engine's reload-on-failure (needs node-llama-cpp); covered by the Vagon re-check.

## Re-check on the Vagon GPU machine
- Load a truncated GGUF while a working model is loaded: the plain message shows, the log has a "Local LLM load failed" warn line, and the working model answers a chat afterwards. Load a voice model that is not downloaded: plain message, warn line, the loaded voice still speaks.

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- PASS (dev app on the VM: node-llama-cpp is excluded from packaged builds): SmolLM2 360M loaded (Vulkan, Tesla T4), "Paris"; loading the 40 MB truncated qwen2.5-0.5b copy → "This model couldn't be loaded. The file may be incomplete: delete it and download it again.", status still smollm2, chat afterwards "Rome"; log: "Local LLM load failed" warn with model id + "Failed to load model". Not-downloaded voice (piper amy) → "This model isn't downloaded yet. Download it first.", warn "Refused voice model load: not downloaded", the loaded VITS voice still spoke; same for a not-downloaded STT model.
- Finding (in T92): in the installed app, where the voice engine is not shipped, loading a downloaded voice says "The file may be incomplete: delete it and download it again" (log: "sherpa-onnx-node is not available") — advice that would make a user delete a good file.
