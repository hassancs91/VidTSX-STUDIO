# T86: Text-to-speech with empty or unsayable text crashes the whole app

Milestone: M1 · Type: fix · Depends on: none · Seriousness: medium (the whole app dies with no message and no log line; latent in release builds today because the voice-engine screens are hidden, but the agent and flow `text_to_speech` tool reaches it as soon as a voice model is on disk)

## What is wrong
Found by review T05 (worker 16, 2026-12-06, real app on the Vagon T4, sherpa-onnx 1.12.35 on Electron 42, voice "VITS LJSpeech (EN)").
1. `audioTtsGenerate` with `text: ''` killed the main process: every window gone, nothing in the app log, only a Windows Error Reporting entry for electron.exe. Reproduced twice.
2. `audioTtsGenerate` with Arabic text (`مرحبا`) to the English voice did the same. Punctuation only (`...`) did not crash (0.6 s of audio).
3. `handleAudioTtsGenerate` and `AudioEngine.generateSpeech` pass the text to sherpa unchecked. The agent tool (`src/main/services/agents/tools/text-to-speech.ts`) refuses empty text, but not text the voice has no letters for, so an agent or flow given non-English text takes the app down.

## What a fix must achieve
No text can crash the app. Empty or whitespace-only text, and text the chosen voice cannot say (none of its characters are in the voice's tokens or lexicon), are refused with a plain message such as "This voice can't read this text. Pick a voice for its language." and logged at warn. Running TTS outside the main process (as the e5 and content-safety engines already do) is an acceptable way to get there, as long as the user sees a plain message.

## Done when
- [x] A test: text the voice cannot say is refused with a plain message before sherpa is called
- [x] The expected-failure mark on "empty or whitespace-only text is refused with a plain error before sherpa is called" (`src/audio-engine/audio-engine-review.test.ts`) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
`src/audio-engine/tts-text-guard.ts` checks the text before sherpa: empty or whitespace-only text is refused ("There is no text to read..."), and a lexicon voice needs at least one lexicon word or one of its punctuation tokens, a character voice one of its characters ("This voice can't read this text. Pick a voice for its language."). The vocabulary is read from the voice's tokens.txt / lexicon.txt at load; espeak-ng voices (data dir) get only the empty-text check, since espeak phonemizes any text. `handleAudioTtsGenerate` logs a refusal at warn and any other failure at error, with a plain message on screen.

## Re-check on the Vagon GPU machine
- In the real app, `audioTtsGenerate` with empty text and with Arabic text to "VITS LJSpeech (EN)" each answer a plain message, the app stays up, and the log has a "Text-to-speech refused" warn line. Also try an English word the lexicon lacks.

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- PASS (dev app on the VM: sherpa-onnx is excluded from packaged builds by electron-builder.yml): VITS LJSpeech loaded; "" and "   " → "There is no text to read. Type some text and try again."; Arabic text and "Zyxqvt Brrmph" → "This voice can't read this text. Pick a voice for its language."; the app stayed up after each; "Hello Zyxqvt world" spoke the known words (0.8 s); a normal sentence spoke afterwards. Log: four "Text-to-speech refused" warn lines (codes empty-text / unsayable-text, text length, model id).
- Finding: the other failure line, "Text-to-speech failed", logs `[object Object]` instead of its detail (seen in the installed app) — T92.
