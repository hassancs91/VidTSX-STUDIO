# T92: "Text-to-speech failed" logs [object Object]; a missing voice engine is reported as a broken file

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (breaks the Structured logs and Error handling rules; the voice screens are hidden in release builds)

## What is wrong
Found by review T05 (worker 18, 2026-12-06, installed app and dev app on the Vagon T4).
1. `handleAudioTtsGenerate` (T86) calls `log.error('Text-to-speech failed', { modelId, error })`, but logEngine's signature is `error(message, error?, context?)`: the log line reads `"error":{"name":"Error","message":"[object Object]"}` with no model id and no engine detail. `audio-handlers-tts.test.ts` pins the wrong shape (`calls[0][1]` = the context). The same misuse exists elsewhere (image-safety.ts, remotion-bundler.ts, agent-memory.ts, project-writer.ts, tone-audio-extractor.ts; older code, worth one sweep).
2. Packaged builds leave out sherpa-onnx and node-llama-cpp (electron-builder.yml). There, loading a DOWNLOADED voice answers "This model couldn't be loaded. The file may be incomplete: delete it and download it again." (log: "sherpa-onnx-node is not available"). The advice would make a user delete a good file. The agent's text_to_speech tool can reach this path.

## What a fix must achieve
The TTS failure (and the other misuses) log the error as the error argument and the model id as context. When the voice or LLM engine is not in the build, the answer says local voice / local LLM is not available in this version, and never tells the user to delete a file.

## Done when
- [x] A test: a voice load when the engine is not available answers a plain "not available in this version" message, not the delete-and-download one
- [x] The expected-failure mark on "passes the engine error as the error argument and the model id as context" (`src/main/ipc/audio-handlers-tts-log-review.test.ts`) is removed, and the test passes.

## Fix (worker 19, 2026-12-06)
- Log lines: `log.error('Text-to-speech failed', err, { modelId })`. The same misuse fixed in image-safety.ts, remotion-bundler.ts (both lines; the cause stays as context), agent-memory.ts, project-writer.ts, tone-audio-extractor.ts, and one more found by the sweep: sd-cli-runner.ts ("sd-cli spawn threw before the process started"). project-writer's own `ProjectWriterLog` interface had the wrong `error(message, context)` shape too; it now matches logEngine. A grep for `.error('…', {` / `.fatal('…', {` over src now finds none. `audio-handlers-tts.test.ts` pins the right shape (error, then `{ modelId }`).
- Missing engine: `isEngineMissing()` (local-model-messages.ts) recognises the engines' own "sherpa-onnx-node is not available" / "node-llama-cpp is not available". Voice and speech-to-text loads then answer "Local voice models aren't available in this version of VidTSX. Your downloaded files are fine: keep them."; local LLM loads the same with "Local language models"; the agent's text_to_speech tool answers the voice line too. The log keeps the engine text at warn. A damaged file still gets the delete-and-download advice.
- Tests: the review test passes as a normal test; new engine-missing tests in `audio-handlers-tts.test.ts` (voice, speech-to-text, damaged file still advised), `llm-local-handlers-review.test.ts` and `text-to-speech.test.ts`.
- Not checked in a packaged build (the laptop holds no packaged build with a downloaded voice, and no downloads here). Re-check on the Vagon machine when convenient (can wait): in the installed app, loading a downloaded voice answers the "not available in this version" line, and a forced TTS failure in the dev app logs the error with its message and `{ modelId }`.
