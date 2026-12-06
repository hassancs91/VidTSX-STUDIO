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
- [ ] A test: a voice-model load for a model that is not downloaded answers a plain message, is logged, and keeps the loaded model
- [ ] The expected-failure mark on "a failed load is logged with the model id and the engine detail" (`src/main/ipc/llm-local-handlers-review.test.ts`) is removed, and the test passes.
- [ ] The expected-failure mark on "the answer is a plain message without a file path" (same file) is removed, and the test passes.
