# Audio Studio, first slice: Speak

Status: plan LOCKED by Hasan on 2026-12-12 for release 1.7. Nothing is built, and building has not started.

This plan covers the first slice of the Audio Studio: a tab shell that holds today's Transcribe page, plus a new Speak tab that replaces the voice playground (`D:\Projects\voice-playground`). It narrows and details rows A4, A6 and part of A10 of Track A in `docs/v2-models/PLAN.md`, and card B1 in `docs/feature-menu/FEATURES.md`. It closes Studio gaps 7, 10 and 32 in `D:\Projects\content-creator\studio-gaps.md`.

## What the user gets

1. The sidebar entry "Transcribe" becomes "Audio". The screen has two tabs: Transcribe (today's page, unchanged) and Speak.
2. In Speak, the user writes or pastes a script, picks an engine and a voice, and makes takes. Each take can be played, starred, noted, checked against the script, and locked.
3. When the takes are locked, "Send to Studio" places them on an audio lane of a Studio project with their word times, so captions need no second transcription.
4. In Studio, the Script tab offers "Voice this script", and the media panel can bring in a saved voice script.
5. The Studio assistant can voice a script or one beat, and can read a voice script's parts and times.

## Decisions taken (Hasan, 2026-12-12)

| Decision | Choice |
|---|---|
| First slice | Speak only, inside a tab shell with Transcribe. Voices, Clean up and Sound come later. |
| Engines in the first slice | ElevenLabs (cloud) and the local voices the app already has. |
| ElevenLabs controls | The user picks the voice from their own account and the model, and sets stability, similarity, clone strength and the first-take seed. A control shows only when the chosen model supports it. |
| Where voice scripts live | Standalone documents. A Studio project links to them. A script can be voiced before any project exists. |
| Cloned voices | Only the voices already in the user's ElevenLabs account are listed. No cloning screen and no local cloning in this slice. |
| Local voice upgrade | The sherpa 2.0 upgrade (Track A, row A3) does not block this slice. |
| Release | 1.7. |
| Send to Studio with no project chosen | The picker offers both: an existing project or a new one. |
| Default check engine | Local Whisper when it is installed. Cloud is the user's choice. |

## What is kept from the voice playground

These behaviours are the specification for the Speak tab. The reference code is `tools/narrate.py` and `tools/editor/voice_server.py` in the playground.

- **Two kinds of script.** Beat by beat: pasted text splits at blank lines and each beat is its own request. One shot: the whole script is one request.
- **Parts.** A line such as `## The fix` starts a part. It is never sent to the engine. `(face)` in the name marks a part that needs a face clip. Parts can be added, renamed or moved after voicing without losing the lock.
- **Send only the typed text.** No default direction line, no rewriting of words, no neighbouring text. "Send my line breaks" is a per-script switch, off at first.
- **The exact request is visible.** Each beat shows what will be sent and its character count before the click. Nothing is spent without a click.
- **Takes.** The first take uses the script's seed; each further take uses a new random seed. A take keeps the settings and text it was made with. Deleting moves the files to a trash folder.
- **Lock.** Locking a take makes the beat say what that take says. Editing a locked beat's words unlocks it.
- **Word check.** A transcription of the take is compared with the script after both are normalised (numbers, money, percent, dots and slashes spoken out). The check fails under a 0.93 match, and in a one-shot script also when three or more words in a row are lost, added or changed.
- **Word times.** Taken from the engine's alignment when it gives one. The word after an inline tag, and any word under 60 ms, is corrected from the transcription.
- **Keep audio, use new text.** A typo fixed after voicing carries the take's word times onto the new text and locks it.
- **Import audio.** A recording can be added as a take. Its word times come from the transcription.
- **Settings.** Per script, with "Save as default" and "Use defaults".
- **Tags.** A chip row of inline tags per script, with "+ tag". Tags in the text are highlighted.

What changes from the playground:

- The word check runs on the app's own transcription engine, so it can use local Whisper at no cost or any cloud engine the user has a key for. AssemblyAI is no longer required.
- The voice, the model and the engine are choices, not constants.
- Spending is recorded in the app's usage log.
- Hand off goes to the library and a Studio project, not to a folder of files and a manifest.

## Design

### 1. Speech engine (main process)

A new engine folder, `src/speech-engine/`, shaped like `src/video-engine/`: a provider interface, a registry, presets with a `credentialId`, and providers.

```ts
interface SpeechProvider {
  id: string;
  capabilities: SpeechCapabilities;
  listVoices(): Promise<SpeechVoice[]>;
  listModels(): Promise<SpeechModel[]>;
  speak(request: SpeechRequest, signal: AbortSignal): Promise<SpeechResult>;
}
```

- `SpeechCapabilities` says what the provider and model support: word alignment, seed, inline tags, each voice setting with its range, the character limit per request, and whether a request costs money.
- `SpeechResult` carries the audio bytes, the format, the duration, the alignment when there is one, and the exact request that was sent.
- Providers in this slice:
  - `elevenlabs-speech-provider.ts`: text to speech with timestamps, the account's voice list and model list. The key comes from the shared key store (`credentialId: 'elevenlabs'`) and is added to the request in main only.
  - `local-speech-provider.ts`: wraps the existing `AudioEngine.loadTtsModel` and `generateSpeech`. No alignment, no seed; speed and speaker only.
- `src/shared/providers/registry.ts` gains a `speech` capability, and ElevenLabs lists it.
- A later provider (OpenAI, fal, a Python-runtime model) is one new provider file plus a preset.

### 2. Script and check rules (shared, pure)

`src/shared/speech/` holds the rules ported from `narrate.py`, one file per job, each with unit tests that include a failure case:

- splitting text into beats and parts, and building the exact request
- normalising words for comparison, the word check and the lost-run test
- grouping a character alignment into words, skipping bracketed tags
- correcting word times from a transcription
- timing the parts
- carrying word times onto corrected text

The playground's own tests (`tests/test_one_shot.py`) give the cases to port.

### 3. Voice script store (main process)

- One folder per voice script under the user data folder, through `src/main/utils/paths.ts`: `voice-scripts/<id>/script.json`, `takes/<beat>/<take>.<ext>`, a words file beside each take, and `trash/`.
- `script.json` holds the title, the kind (beats or one shot), the engine, voice, model and settings, the tag chips, the beats with their takes and locks, and the last hand off.
- A service in `src/main/services/voice-scripts/` owns reading and writing. Writes are whole-file and serialised per script.
- The check calls the existing `run-transcription.ts` with the engine the user picked for checking.

### 4. IPC

New channels under `speech:*` (providers, voices, models, speak, cancel, progress) and `voice-script:*` (list, create, load, save, generate take, check take, import take, adopt, lock, update take, delete take, send to Studio). Every handler validates type, size and allowed values, wraps its body in try/catch and returns a typed error. The renderer never sees a key.

### 5. Screen

- A new feature module, `src/features/audio-studio/`, holds the tab shell and the Speak tab. The shell renders the transcription feature's screen from `src/renderer/` wiring, so the two features do not import each other.
- Speak layout follows the Transcribe page: settings on the left (engine, voice, model, voice settings, seed, line breaks, check engine), the script and takes on the right.
- The engine line is plain: "Runs on this computer, free" or "ElevenLabs, about 412 characters".
- Loading, empty and error states for the script list, the voice list and each take. All text follows the wording rules in UI_SPEC.md.
- The tab sits behind a dev-preview flag, `audio-studio`, until Hasan's own pass.

### 6. Studio hand off, both ways

- **Send to Studio** files each locked take to the library as speech, imports it into the chosen project, places the takes end to end on an audio lane, and writes each take's word times as the asset's transcript (`<project>/cache/transcripts/<assetId>.json`, the format captions already read). The asset records which voice script, beat and take it came from.
- The Speak tab then shows each part's start and end on the timeline and which parts need a face clip.
- **From Studio:** the Script tab gets "Voice this script", which opens Speak with a new voice script made from the project's script and linked to the project. The media panel gets "From a voice script", which runs the same hand off for a script chosen from a list.
- Re-sending after a re-voice replaces the earlier clips of the same voice script and keeps their place.

### 7. Assistants

- Studio assistant: `generate_voice` (text or a beat, engine and voice optional; makes a take, checks it, files it, imports it; the assistant then uses `insert_asset`) and `get_voice_script` (beats, locks, parts and times). Both ids are appended to `STUDIO_TOOL_IDS` and described in the tools prompt.
- General agents and Flows: `text_to_speech` gains optional engine and voice fields and calls the speech engine. Its default stays the local voice, so existing flows behave the same.
- A paid engine is used by an assistant only when the user's settings allow paid generation, as the image and video tools already do.

## Build order

| Step | Work | Done when |
|---|---|---|
| P0 | Checks before building. (a) Load each local voice family once in the dev app. (b) One small ElevenLabs request with timestamps to record the real reply shape, and the voice and model list calls. | A short note lists which local voices speak today, and the reply shapes are saved as test fixtures. |
| P1 | Speech engine, both providers, `speech:*` channels, usage logging. | A test speaks through each provider with a stand-in; a bad key gives a plain message. |
| P2 | Shared script and check rules, with the ported tests. | The playground's test cases pass here. |
| P3 | Voice script store and `voice-script:*` channels, including check, import, adopt, lock and trash. | A script can be made, voiced, checked and locked from tests with stand-in providers. |
| P4 | Tab shell and Speak tab behind the flag. | Every function of the old Transcribe page works in its tab; a script is voiced and locked by keyboard alone; the accessibility scan is clean. |
| P5 | Studio hand off both ways. | A locked script lands on an audio lane with captions timed from its own word times, with no transcription run. |
| P6 | Assistant tools. | The Studio assistant voices a beat and places it on the timeline in one turn. |
| P7 | Hasan's pass on a real Short, then the flag goes on and the playground is retired. | The race condition one-shot script gives the same parts and times here as in the playground. |

## Known risks

- **Local voices may not all load.** `AudioEngine.loadTtsModel` (`src/audio-engine/audio-engine.ts`, lines 597 to 607) always builds a VITS config. The Kokoro entries ship a separate voices file that this config never names, so Kokoro is likely not loading today. P0 confirms it. If so, the first slice offers only the local voices that do speak, and the Kokoro fix rides with the sherpa upgrade (A3) or a small fix of its own.
- **Local Whisper word times.** Some real words are stamped 0 to 20 ms long. The check only needs the words, so it is not affected. Word times for imported recordings and for engines with no alignment are affected, and the same correction rules apply.
- **Loudness.** The library normalises generated audio to -20 LUFS. Voice for a Short wants about -14 (gap 16). This slice keeps the library's rule; delivery loudness is card B6.
- **File size.** The Speak tab is the largest screen in this plan. It is split by job from the start (script editor, beat row, take row, settings panel, parts list) to stay under the 300-line rule.

## Not in this slice

- Voices tab, cloning and the consent record (A7)
- Clean up and Sound tabs (A8, A9)
- The sherpa 2.0 upgrade and new local voices (A3)
- Speech jobs through the outside door (card A8)
- Avatar clips for the face parts (gap 10, HeyGen half)
- Per-video feedback records (gap 40)

## Open questions

None. The three raised on 2026-12-12 (release, the project picker, the default check engine) are answered in "Decisions taken".
