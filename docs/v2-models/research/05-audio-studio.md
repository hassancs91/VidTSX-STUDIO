<!--
Research report: Audio Studio product proposal and local audio models.
Written by a research sub-agent on 2026-11-17 for the V2.0 planning session; saved verbatim.
Nothing in it was run on hardware unless the report says so. Web facts are as of 2026-11-17.
Decisions taken on top of this report, and the build plan, are in ../PLAN.md.
-->
# Audio Studio: product proposal and local model shortlist (2026-11-17)

Research only. No repo file was touched and no model was downloaded or run, so every speed figure below is a vendor or model-card number unless marked est.

## Headline findings

- **One dependency bump unlocks most of V2.0.** `sherpa-onnx-node` 2.0.1 (26 Oct 2026; the app pins 1.12.35) adds voice cloning, Arabic voices, Parakeet, Cohere Transcribe, Qwen3-ASR, denoise, stem separation and diarization, all on CPU.
- **That bump is breaking.** 2.0.0 removed espeak-ng to become GPL-free, and `data_dir` is now ignored. Today's Piper, Kokoro v0.19, VITS and Kitten entries need lexicon-based repacks. The 1.12.35 build we ship still has espeak-ng (GPL-3) built in.
- **Three September picks fail on licence.** OmniVoice weights are CC-BY-NC, ZipVoice states no weight licence (same Emilia training data), and the MMS_FA aligner is CC-BY-NC.
- **Arabic is the hard part.** No permissive model gives Arabic word timestamps and verbatim text together, and Qwen3-ForcedAligner does not cover Arabic. Arabic TTS now has permissive options, but none has been listened to.
- **Still missing:** a permissive verbatim (filler-keeping) recogniser and a cleanly licensed video-to-sound foley model.

## 1. Audio Studio proposal

### Modes

| Tab | Ship | Input and output | Key controls | Connects to |
|---|---|---|---|---|
| Transcribe | V2.0 | File, timeline clip or recording; transcript with word times and speakers; SRT/VTT/TXT/JSON | Language, "Keep filler words (for auto-cut)", speakers on/off, custom vocabulary | Same transcript store as Studio captions, auto-cut and text editing; `transcribe` agent tool; Flows node |
| Speak | V2.0 | Script to voice-over WAV/MP3 | Voice, language, speed, regenerate one paragraph, pronunciation fixes, pauses | "Add to timeline", then auto-transcribe for anchored titles; `text_to_speech` tool gains a voice id; library asset `sound: 'speech'` |
| Voices | V2.0 | 5–30 s sample (record, file or clip range) to a saved voice | Consent step, name, language, test line, sample quality check | Used by Speak, Dub and Voice changer |
| Clean up | V2.0 | Clip to cleaned clip, optional stems | Remove noise (strength), Isolate voice, Remove music, Normalise loudness, A/B preview | "Enhance audio" clip action in Studio; agent tool; Flows node; new asset linked to the original |
| Sound (SFX and music) | V2.0 on cloud, local in V2.1 | Prompt to clip | Length, loop, instrumental, lyrics, variations | Existing `generate_sfx` / `generate_music` tools and library filing |
| Voice changer | V2.1 | Your recorded performance plus a target voice | Target voice, pitch, keep background | Voices library; clip action |
| Dub / Translate | V2.1–2.2 | Clip plus target language; translated voice track and captions | Voice per speaker, keep music bed, timing strictness, editable translation | Chains Transcribe, the local LLM, Speak/Clone and Separate |
| Foley | Later | — | — | No cleanly licensed model exists |

Why this cut: V2.0 takes everything that runs on CPU with permissive weights or reuses code that already exists. The app already has sherpa TTS (reachable only from Tools → Voice AI Tester) and ElevenLabs SFX and music with library filing. Voice changer has the weakest permissive models and the highest misuse risk. Dubbing needs four other modes to be solid first.

### Screens, in words

- **Shell:** one screen with a tab strip, keeping today's layout of a 320 px settings panel on the left and the result on the right. One shared history list with search replaces "Recent Transcriptions", which also delivers Release 1 of `transcription-future-improvements.md`.
- **Transcribe:** today's page, plus a capability line under the engine ("Word timing · Speakers · Keeps ums") driven by the existing `SttModelFeatures` flags, and a "Send to Studio" button.
- **Speak:** script editor split into paragraphs, each with its own play and regenerate. A voice grid shows built-in and "My voices" together. The footer shows length and a single "Add to timeline" action.
- **Voices:** a card grid. "New voice" opens a three-step sheet: who is this, record or pick a sample, test line.
- **Clean up:** waveform before and after, three toggles and one strength slider.

### Local and cloud in one UI

- **One Engine control per tab:** Auto (default), On this computer, Cloud. Auto picks by hardware tier, language and what is installed.
- **One plain status line:** "Runs on this computer · free · about 2 min" or "ElevenLabs · about $0.03". Model names sit behind "Change model".
- **Capability badges instead of model names**, and an inline "Download voice pack (93 MB)" in place of a trip to AI Models.
- **Cloud gap to close:** the ElevenLabs key is wired only for SFX, music and Scribe. Speak, clone, voice changer, isolate and dub endpoints would be new provider code. Keys stay in main.

### Voice library

- **Storage:** a folder per voice holding the reference WAV, its transcript, cached per-engine embeddings and a `consent.json` (who, date, pledge version, sample hash, "my own voice" or "I have permission").
- **Built-in voices** appear in the same grid, tagged "Built-in".
- **Local only.** A sample leaves the machine only when a cloud engine is chosen, with a notice. Export and import of a voice re-runs the pledge.

## 2. Recommended model per mode and tier

"AR" marks the Arabic pick where it differs.

| Mode | Beginner default | CPU-light | CPU-heavy | GPU 4 GB | GPU 8 GB | GPU 12+ GB |
|---|---|---|---|---|---|---|
| Transcribe | Whisper via whisper.cpp (have) | Whisper base/small; Parakeet TDT v3 int8 for 25 European languages. AR: Nemotron 3.5 streaming 0.6B int8 | Whisper large-v3-turbo with VAD and `--dtw`. AR: Cohere Transcribe 14-language int8 plus an aligner | Same models on whisper.cpp CUDA or parakeet.cpp Vulkan/CUDA | Later: Cohere Transcribe Arabic or Qwen3-ASR 1.7B | Evaluate VibeVoice-ASR (diarized long-form) |
| Speak | Kokoro v1.0 (have) | Kokoro; KittenTTS 0.8. AR: Supertonic 3, Nabra-82M | Add MOSS-TTS-Nano (20 languages) | Qwen3-TTS 1.7B CustomVoice and VoiceDesign | VoxCPM2 voice design | Same |
| Clone | Pocket TTS (English) | Pocket TTS. AR: MOSS-TTS-Nano | Same; ZONOS3-Mini if it measures well | Qwen3-TTS 0.6B/1.7B Base; ZONOS3-Mini | VoxCPM2 (about 8 GB) | VoxCPM2; IndexTTS-2.5 behind the licence dialog |
| Clean up | DPDFNet 48 kHz | DPDFNet; loudness normalise | Add DeepFilterNet3 | Same | Same | Same |
| Separate | UVR MDX-Net vocal (CPU) | Spleeter 2-stem | UVR MDX-Net; Demucs | Mel-Band RoFormer | Same | Same |
| Speakers | sherpa pyannote-seg-3.0 | Same | Nemotron-3-Diarization | Same | Same | Same |
| Music | ElevenLabs (cloud) | Cloud | Cloud | ACE-Step 1.5 turbo, no LM | Turbo plus 0.6B/1.7B LM | ACE-Step 1.5 XL |
| SFX | ElevenLabs (cloud) | Cloud | Cloud | Cloud | MOSS-SoundEffect v2 (est.) | Same |
| Voice changer | ElevenLabs (cloud) | MeanVC2 (16 kHz only) | Same | Chatterbox VC (est.) | Same | Same |

## 3. Candidates

Windows behaviour is unverified unless stated.

### Speech to text, alignment, speakers

| Model (date) | Licence | Size | Languages, Arabic | Timestamps | Route |
|---|---|---|---|---|---|
| Whisper large-v3-turbo (Oct 2024) | MIT | 1.6 GB | 99, Arabic yes; large-v3 scores 36.9 WER on the Arabic leaderboard | Token times; `--dtw` option | Lane 2, have. Bump whisper.cpp v1.8.3 to v1.9.5 |
| Parakeet TDT 0.6B v3 (Aug 2025) | CC-BY-4.0 | int8 464 MB | 25 European, no Arabic | Native word and token durations | sherpa 2.0.1; `parakeet-cli` in whisper.cpp 1.9+; parakeet.cpp v0.6.1 (Windows CPU/Vulkan/CUDA zips) |
| Cohere Transcribe 03-2026 (Mar 2026) | Apache-2.0, gated on HF | int8 1.6 GB | 14 including Arabic | None | sherpa (ungated copy) |
| Cohere Transcribe Arabic (7 Jul 2026) | Apache-2.0, gated on HF | 2B, 4.1 GB | Arabic dialects and Arabic-English mixing; 25.87 WER | None | Python lane or community ONNX; not in sherpa |
| Qwen3-ASR 0.6B / 1.7B (Jan 2026) | Apache-2.0 | int8 837 MB / 4.7 GB | 52 including Arabic | None | sherpa (0.6B). `qwen-asr` pins transformers 4.57.6, so not our Python stack |
| Nemotron 3.5 ASR streaming 0.6B (Jun 2026) | OpenMDW-1.1 | int8 453 MB | 40 locales, Arabic "transcription-ready" | Transducer token times | sherpa; parakeet.cpp |
| Moonshine v2 (2026) | Streaming models MIT; legacy non-English models non-commercial | 28–113 MB | Includes a tiny Arabic streaming model | Not documented | sherpa |
| VibeVoice-ASR (Jan 2026) | MIT | 17 GB | 51 including Arabic | Diarized long-form | Python, 12+ GB est. |
| FuseAlign (Nov 2026) | Apache-2.0 | Q8 GGUF 0.51 GB | 73 languages, Arabic not confirmed | Aligner, 1 ms grid | C++ CLI or torch |
| Omnilingual ASR CTC 300M (Nov 2025) | Apache-2.0 | int8 278 MB | 1,600 languages | CTC token times | sherpa; candidate Arabic aligner |
| Nemotron-3-Diarization (23 Sep 2026) | OpenMDW-1.1 | 100M | Up to 8 speakers; DER 12.7 on DIHARD III vs 19.1 for Sortformer v2.1 | — | Community ONNX; parakeet.cpp |
| pyannote community-1 | CC-BY-4.0, gated | 30 MB | — | — | pyannote.audio 4.1.0 needs torch ≥ 2.8, torchcodec, lightning |

### Speech and cloning

| Model (date) | Licence (code / weights) | Size | Speed or VRAM | Languages, Arabic | Clone | Route |
|---|---|---|---|---|---|---|
| Kokoro-82M v1.0 (no update since Apr 2025) | Apache | int8 126 MB | CPU | 8, no Arabic | No | sherpa, have; needs the lexicon repack |
| Nabra-82M (Jul 2026) | Apache | int8 78 MB | CPU | Arabic (MSA); wants diacritized text | No | sherpa ≥ 1.13.8 |
| Supertonic 3 (May 2026) | MIT / OpenRAIL-M | int8 122 MB | CPU | 31 including Arabic | Not in open weights | sherpa; upstream repo archived Sep 2026 |
| KittenTTS 0.8 (Feb 2026) | Apache | 29–64 MB | CPU | English | No | sherpa |
| Pocket TTS v4.0.1 (21 Oct 2026) | MIT / CC-BY-4.0, cloning repo gated | 100M, int8 93 MB; new 18M/7M/2M English | 2.3–2.5× real time on 4 x86 vCPUs | en fr de pt it es nl | Yes, no transcript | sherpa (English, Jan weights); pip `pocket-tts` (torch ≥ 2.5, numpy ≥ 2, fits); Rust exe for small English models |
| Phonon 31M (20 Oct 2026) | Apache (the 40M multilingual models are CC-BY-NC) | 64 MB GGUF | 11.6× real time on one M5 core | English | Claimed | Own runtime (Rust, Python, WASM); arena 1109 vs Kokoro 1060 |
| MOSS-TTS-Nano (Apr 2026) | Apache | 100M, 0.24 GB | Real time on one M4 core | 20 including Arabic | Yes | Official ONNX CPU runtime without torch; fits the Python CPU stack as is |
| ZONOS3-Mini (9–14 Nov 2026) | MIT / Apache | 800M, 100M active | Not stated | 43 including Arabic; text normalisation for 9, not Arabic | Yes, 5–60 s | C++/ggml CLI (CPU, CUDA, Vulkan); no prebuilt binaries |
| Qwen3-TTS 0.6B / 1.7B (Jan 2026) | Apache | GGUF | Not stated | 10, no Arabic officially | Yes, plus voice design | qwentts.cpp (MIT); pip pins transformers 4.57.3 |
| VoxCPM2 (Apr 2026) | Apache / Apache | 2B, 5 GB | About 8 GB VRAM; RTF 0.30 on a 4090 | 30 including Arabic; 48 kHz | Yes, plus voice design | pip `voxcpm` 2.0.3 (needs torchcodec) or VoxCPM.cpp |
| Chatterbox Multilingual V3 / Turbo / Nano / Flash | MIT | 0.5B | Not stated | 23 including Arabic | Yes; Perth watermark always on | Pins torch 2.6.0, transformers 5.2.0, numpy < 2; README says retired since Aug 2026 |
| silma-tts (Mar 2026) | MIT / Apache | 150M | RTF 0.12 on a 4090 | Arabic (MSA) and English | Yes | Needs NeMo text processing (pynini), awkward on Windows |
| IndexTTS-2.5 (10 Aug 2026) | bilibili licence | — | — | zh en ja es ar; emotion control | Yes | Licence dialog only |

### Voice changer, music, SFX, cleanup

| Model (date) | Licence | Notes | Route |
|---|---|---|---|
| Chatterbox VC | MIT | Zero-shot; `vc.py` in the repo | Python, same pin problem |
| MeanVC2 (Jun 2026) | Apache-2.0 | 18M; RTF < 0.633 on one core; 16 kHz output; English and Chinese | Python (torch 2.5.1 pins) |
| RVC / Applio 3.7.1 (26 Oct 2026) | MIT | Needs a trained model per voice | Python |
| ACE-Step 1.5 turbo 2B (Jan 2026), XL 4B (2 Apr 2026) | MIT | Q8 GGUF: DiT 2.4 GB, encoder 0.75 GB, VAE 0.32 GB, optional LM 4.2 GB; under 10 s per song on a 3090; lyrics in 50+ languages | acestep.cpp (MIT) or the official uv stack (Python 3.11–3.12) |
| Stable Audio 3 Small SFX / Small Music / Medium (20 May 2026) | Stability Community, under $1M revenue; gated | Trained on fully licensed data; small models target laptops | `stable-audio-3` library; licence dialog; gating breaks one-click |
| HeartMuLa-oss-3B (Jan 2026) | Apache-2.0 | 15.8 GB | Python, high VRAM |
| MOSS-SoundEffect v2 (25 May 2026) | Apache-2.0 | 1.3B; 48 kHz; up to 30 s; wants Python 3.12 and torch.compile (`TORCHDYNAMO_DISABLE=1` turns it off) | Python |
| DPDFNet 48 kHz HR | Apache-2.0 | 10 MB; streaming CPU | sherpa |
| DeepFilterNet3 | MIT / Apache | 48 kHz; pip pins numpy < 2 | `deep-filter` 0.5.6 Windows exe |
| VoxLock (Oct 2026) | Apache-2.0 | 27M; keeps one enrolled speaker; 16 kHz, so for pre-STT cleanup only | sherpa 2.0.1 |
| UVR MDX-Net, Spleeter | Checkpoint licences unstated / MIT | 28–64 MB; RTF 0.6–0.7 and 0.08 on one thread | sherpa |
| Demucs 4.1.0 (Jul 2026 fork) | MIT | 4 stems; torch ≥ 2.1 | Python |
| audio-separator 0.48.0 (29 Oct 2026) | MIT package; per-checkpoint licences | Mel-Band RoFormer; numpy ≥ 2, torch ≥ 2.3 | Python, fits |

Is generated music safe for commercial video?
- **ACE-Step:** MIT weights put no restriction on outputs. Its licensed-data claim reached me only through secondary sources; the repo itself does not state it.
- **Stable Audio 3:** the only one with a first-party "fully licensed data" statement, but capped and gated.
- **Either way:** similarity to existing songs and Content ID claims remain the user's risk.

## 4. Runtime additions and ship order

| Lane | Addition | Effort (est.) | Risk |
|---|---|---|---|
| sherpa | 1.12.35 to 2.0.1: new model types, denoiser, separation and diarization APIs, catalogue repack for the espeak removal | 1–2 weeks | Medium: breaking API, CPU only |
| Binary | whisper.cpp v1.8.3 to v1.9.5 (adds `parakeet-cli`, VAD-aware token times) | Days | Low |
| Binary | parakeet.cpp v0.6.1 for GPU Parakeet; `deep-filter` exe | Days each | Low |
| Binary | qwentts.cpp and acestep.cpp: neither has GitHub releases, so we build CPU, Vulkan and CUDA ourselves | 1–2 weeks each | Medium: single-maintainer projects, both pushed today |
| Python | Stack 2026.11: soundfile, sentencepiece, librosa 0.11.0, torchaudio 2.11.1, audio-separator, demucs, pocket-tts | About a week plus runners | Medium |
| Python | VoxCPM2 | Days after the bump | torchcodec needs FFmpeg DLLs on Windows |
| Python | Chatterbox | Vendoring or a second stack | High; only worth it if it wins the Arabic test |

Two Python pin facts change the September plan. torchaudio is no longer versioned with torch: the latest is 2.11.1 and requires torch ≥ 2.11, so there is no "torchaudio 2.14". librosa 1.0 requires Python ≥ 3.12, so pin 0.11.0 on our 3.11 stack.

Suggested order:
1. **Wave 0, no new runtime.** Fix the dropped words and speakers on save, bump whisper.cpp, add turbo with VAD and `--dtw`, build the Audio Studio shell, and surface the existing sherpa TTS and cloud SFX/music.
2. **Wave 1, sherpa 2.0.1.** Parakeet v3, Pocket TTS cloning, Supertonic 3 and Nabra for Arabic, DPDFNet, UVR separation, diarization, voice library with consent.
3. **Wave 2, Python 2026.11.** MOSS-TTS-Nano (Arabic cloning on CPU), Pocket TTS in seven languages, RoFormer, Demucs.
4. **Wave 3, GPU binaries.** qwentts.cpp, acestep.cpp, and ZONOS3-Mini if it measures well.
5. **Wave 4.** VoxCPM2, voice changer, dubbing, and the licence dialog for Stable Audio 3 and IndexTTS-2.5.

## 5. Excluded

| Model | Reason |
|---|---|
| OmniVoice | Weights CC-BY-NC (README) |
| ZipVoice | No weight licence stated; Emilia training data |
| MMS_FA aligner | CC-BY-NC 4.0 |
| CrisperWhisper 2.0 | Non-commercial research licence |
| F5-TTS, Habibi-TTS, Fish S2 Pro, OpenAudio S1 mini, Phonon 40M, YuE2-3B, MusicGen, MMAudio | Non-commercial or research-only weights |
| Seed-VC | GPL-3.0, repo archived Apr 2025 |
| Foley-Omni | Own checkpoint is MIT, but it needs CC-BY-NC third-party checkpoints |
| HunyuanVideo-Foley | Tencent community licence, unchanged |
| pyannote community-1, Stable Audio 3 | Gated downloads; Stable Audio could return behind a dialog if you accept a Hugging Face login step |
| Nemotron 3.5 Transcribe (28 Oct 2026) | 30B mixture-of-experts, not desktop-sized |
| StuPASE, MiDashengLM-Gen | 16 kHz output |
| RE-USE | Needs mamba-ssm |
| Resemble Enhance, ClearerVoice | Stale pins (torch 2.1.1; numpy < 2) |

## 6. Safety and consent for cloning

How serious tools handle it: Descript requires the speaker to read and record a consent statement, and builds the clone from it. ElevenLabs uses an attestation for instant clones, verification for professional clones, and blocks high-risk voices. Consumer Reports (March 2025) found four of six products relied on a checkbox alone.

Recommendations:
- **"My voice" path:** record in the app while reading a randomly generated sentence. That one recording is the liveness check, the cloning sample and its transcript.
- **"Someone else's voice" path:** file upload, typed attestation, and an optional recorded consent clip stored with the voice.
- **No shortcuts to misuse:** no celebrity presets, no voice marketplace, no clone-from-URL.
- **Watermark:** apply Perth (MIT, `resemble-perth` 1.0.1) to every cloned output and write an "AI-generated voice" tag into the file and the project. Be honest in the UI that a fork can remove it; it protects the honest user's provenance.
- **Export reminder:** when a project has AI voice lanes, remind the user about YouTube's synthetic-content label.
- **Model terms:** show Pocket TTS's prohibited-use clause and Supertonic's OpenRAIL-M terms in the planned licence dialog.
- **Two items I did not verify:** AudioSeal's weight licence as a second watermark, and the current status of the EU AI Act's synthetic-audio marking duty.

## 7. Measure on real hardware first

1. Arabic listening test by Hasan: Supertonic 3, Nabra, MOSS-TTS-Nano, ZONOS3-Mini, VoxCPM2, Chatterbox V3. This decides the Arabic line-up.
2. Arabic transcription on his own footage: Whisper turbo, Cohere 14-language, Qwen3-ASR 0.6B, Nemotron 3.5 streaming.
3. Arabic word timing: Nemotron token times vs Omnilingual CTC alignment vs FuseAlign.
4. Filler retention: Parakeet v2/v3, Whisper with a disfluency prompt, Qwen3-ASR. Still unverified anywhere.
5. Whether `--dtw` or Parakeet's native durations remove the near-zero-length words.
6. Pocket TTS through sherpa int8 against upstream v4.0.1.
7. CPU speed on a Windows x86 laptop for Pocket TTS, MOSS-TTS-Nano, Parakeet and DPDFNet; every published figure is Apple Silicon or a server.
8. qwentts.cpp, acestep.cpp and ZONOS3-Mini on the GTX 1650 Ti 4 GB.
9. Whether Remotion's stripped ffmpeg has `loudnorm`.
10. Licences of the UVR MDX-Net checkpoints that sherpa hosts.

## 8. Corrections to the September doc

- sherpa-onnx is at 2.0.1, not 1.13.7, and 2.0 is a breaking release.
- OmniVoice is not Apache: the weights are CC-BY-NC. ZipVoice's weight licence is unstated.
- MMS_FA is CC-BY-NC, not MIT/CC-BY.
- Qwen3-ForcedAligner's 11 languages exclude Arabic.
- "acestep.cpp Windows prebuilt" is a stopgap zip on the author's own server. Neither it nor qwentts.cpp has releases.
- Chatterbox Multilingual V3 has 23 languages, not 25, and the repo is marked retired.
- Seed-VC is archived.
- sherpa's Pocket TTS is English only. Upstream now has seven languages and tiny English models.
- Parakeet int8 sizes are 460 MB (v2) and 464 MB (v3), not 1.3 GB and 640 MB.
- whisper.cpp itself runs Parakeet since v1.9.0 (June 2026), a route the doc missed.
- Moonshine's non-English legacy models are non-commercial, not MIT.
- Missed or new: Cohere Transcribe Arabic, MOSS-TTS-Nano, silma-tts, Stable Audio 3, Nemotron-3-Diarization, Phonon 31M, VoxLock, FuseAlign, ZONOS3-Mini.
- Open-weight arena order has changed: Fish Audio Drama 3 at 1279, Phonon 31M at 1109, Kokoro 1060, Chatterbox 1020.

Not re-verified: the llama.cpp `llama-tts` merge, Audio8-TTS (primary pages unreachable), and Arabic in Qwen3-TTS (only a tag on the GGUF repo).

## 9. Sources

Licences, sizes, dates and gating came from the Hugging Face and PyPI JSON APIs. GitHub facts came from the public API through the machine's existing `gh` login, read-only.

**Runtimes**
- https://github.com/k2-fsa/sherpa-onnx/releases
- https://github.com/k2-fsa/sherpa-onnx/issues/3731
- https://github.com/k2-fsa/sherpa-onnx/pull/4055
- https://github.com/k2-fsa/sherpa-onnx/pull/4085
- https://github.com/k2-fsa/sherpa-onnx/blob/master/nodejs-addon-examples/README.md
- https://registry.npmjs.org/sherpa-onnx-node
- https://k2-fsa.github.io/sherpa/onnx/source-separation/models.html
- https://k2-fsa.github.io/sherpa/onnx/tts/all/Arabic/index.html
- https://github.com/ggml-org/whisper.cpp/releases
- https://github.com/ggml-org/whisper.cpp/pull/3735
- https://github.com/mudler/parakeet.cpp
- https://github.com/ServeurpersoCom/qwentts.cpp
- https://github.com/ServeurpersoCom/acestep.cpp
- https://pypi.org/pypi/torchaudio/json
- https://pypi.org/pypi/librosa/json
- https://pypi.org/pypi/chatterbox-tts/json
- https://pypi.org/pypi/audio-separator/json

**Speech to text**
- https://huggingface.co/nvidia/parakeet-tdt-0.6b-v3
- https://huggingface.co/blog/CohereLabs/cohere-transcribe-arabic-07-2026-release
- https://k2-fsa.github.io/sherpa/onnx/cohere_transcribe/index.html
- https://k2-fsa.github.io/sherpa/onnx/qwen3-asr/index.html
- https://huggingface.co/Qwen/Qwen3-ForcedAligner-0.6B
- https://huggingface.co/nvidia/nemotron-3.5-asr-streaming-0.6b
- https://huggingface.co/nvidia/Nemotron-3-Diarization
- https://huggingface.co/Zyphra/fusealign
- https://docs.pytorch.org/audio/main/generated/torchaudio.pipelines.MMS_FA.html
- https://github.com/moonshine-ai/moonshine
- https://huggingface.co/pyannote/speaker-diarization-community-1
- https://huggingface.co/papers/2607.18934

**Speech, cloning, voice conversion**
- https://github.com/kyutai-labs/pocket-tts
- https://huggingface.co/kyutai/pocket-tts
- https://gradium.ai/blog/release-phonon-open-weight
- https://github.com/OpenMOSS/MOSS-TTS-Nano
- https://huggingface.co/Zyphra/ZONOS3-Mini
- https://github.com/Zyphra/ZONOS3-Mini
- https://github.com/QwenLM/Qwen3-TTS
- https://github.com/OpenBMB/VoxCPM
- https://github.com/resemble-ai/chatterbox
- https://huggingface.co/ResembleAI/chatterbox-flash
- https://github.com/k2-fsa/OmniVoice
- https://huggingface.co/Supertone/supertonic-3
- https://huggingface.co/oddadmix/Nabra-82M-v0.1
- https://huggingface.co/silma-ai/silma-tts
- https://github.com/index-tts/index-tts
- https://huggingface.co/ASLP-lab/MeanVC2
- https://artificialanalysis.ai/text-to-speech/leaderboard

**Music, SFX, cleanup**
- https://github.com/ace-step/ACE-Step-1.5
- https://stability.ai/news-updates/meet-stable-audio-3-the-model-family-built-for-artistic-experimentation-with-open-weight-models
- https://huggingface.co/stabilityai/stable-audio-3-optimized
- https://huggingface.co/OpenMOSS-Team/MOSS-SoundEffect-v2.0
- https://github.com/NJU-Speech/Foley-Omni
- https://studio.aifilms.ai/blog/midashenglm-gen-unified-audio-generation-open-source
- https://github.com/Rikorose/DeepFilterNet/releases
- https://huggingface.co/arbazsiddiqui/voxlock
- https://huggingface.co/cisco-ai/stupase

**Products and consent**
- https://github.com/SUP3RMASS1VE/Ultimate-TTS-Studio-SUP3R-Edition
- https://github.com/rsxdalv/TTS-WebUI
- https://help.descript.com/hc/en-us/articles/360046927671
- https://innovation.consumerreports.org/new-report-do-these-6-ai-voice-cloning-companies-do-enough-to-prevent-misuse/
- https://elevenlabs.io/blog/ailas
