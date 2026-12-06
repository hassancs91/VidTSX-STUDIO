# T87: Local speech-to-text (sherpa Whisper) keeps only the first ~30 seconds of a file

Milestone: M1 · Type: fix · Depends on: none · Seriousness: medium-low (silent loss of almost all the text, with timestamps spread over the whole file as if it were complete; the screens that reach it, Tools and the Audio tab's voice engine, are hidden in release builds)

## What is wrong
Found by review T05 (worker 16, 2026-12-06, real app on the Vagon T4). With "Whisper Tiny (EN only)" loaded, `audioSttTranscribe` of a 590 s talk (`speech-10min.m4a`) answered success with 140 characters in 5 segments. Short clips are fine (the model's own 1.wav, 8k.wav and a 4.8 s TTS clip all came back right).
`AudioEngine.transcribeWithOfflineRecognizer` (`src/audio-engine/audio-engine.ts`) gives the whole file to one offline stream and decodes once. Whisper hears 30 s per decode, so the rest is dropped; `buildSegmentsFromTokens` then spreads the short text over the full duration.

## What a fix must achieve
Offline Whisper models transcribe the whole file: the audio is cut into pieces of at most 30 s (ideally at silences, or using sherpa's VAD), each piece is decoded, and the text and segment times are joined with the right offsets. A progress event per piece is a bonus.

## Done when
- [x] A test: segment times from the second and later pieces carry their piece's offset
- [x] The expected-failure mark on "a 120 s file reaches the recognizer in pieces of at most 30 s" (`src/audio-engine/audio-engine-review.test.ts`) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
`src/audio-engine/stt-chunks.ts` cuts the audio into pieces of at most 30 s, each cut at the quietest 20 ms frame in the last 5 s of the window; `transcribeWithOfflineRecognizer` decodes each piece, joins the text, and shifts each piece's segments by its start. Progress reports "Decoding part N of M". Applies to every offline model (harmless for the non-Whisper ones).

## Re-check on the Vagon GPU machine
- Transcribe the 590 s file with sherpa offline Whisper (tiny.en): the text must cover the whole talk and segment times must run to the end.

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- PASS (dev app on the VM): Whisper Tiny EN, speech-10min.m4a (589.7 s) → 83 segments, 785 words / 4,274 characters in 43 s; first segment at 0 s, last ends at 589.06 s, no gap over 5 s, every 30 s window has text (13-69 words).
