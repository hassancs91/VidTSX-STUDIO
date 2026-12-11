# video-18 audit: the old pipeline against VidTSX Studio

> Read-only audit run on 2026-12-01 against the `release-2.0` worktree. Nothing
> was imported into VidTSX, so rows about importing these shots are read from
> earlier audits in `docs/studio/CAPABILITY_GAPS.md`, not tested. Items marked
> (inferred) were not read directly.
>
> This is the evidence behind Part B of `FEATURES.md`. It is not yet written
> into `docs/studio/CAPABILITY_GAPS.md`.

Path prefixes:
- `V18\` = `D:\repos\LWH-Content-Assistant\youtube\videos\video-18\`
- `YT\` = `D:\repos\LWH-Content-Assistant\youtube\`
- "edit plan" = `V18\work\edit-plan-round1.md`
- "ledger" = `docs/studio/CAPABILITY_GAPS.md`

## 1. What video-18 is

A 10:08 video (608.26 s, 18,248 frames, 1920×1080 at 30 fps), fully AI-made
with no camera footage. Hasan's ElevenLabs v4 voice clone narrates 35 scenes.
A HeyGen Avatar 6 face appears only as a small bottom-right corner window.

- **Chapters:** ai-test 0–124.2 s (5 shots), skills-plan 124.2–233.0 s (8),
  build-ship 233.0–608.3 s (22).
- **Shots:** 35 TSX shots cover 100 % of the running time: 21 cutaways
  (451.9 s, 74 %), 14 splits (156.4 s, 26 %), no overlays, no inserts.
- **Face on screen:** about 69 s (11 %), computed from the timeline spans.
- **Cuts:** 34, of which 7 are matched (pixel-continuous).
- **Rounds:** about six review passes. Only the last has a review file; that
  the earlier rounds were chat notes is inferred.

## 2. Step table

| Step | Old pipeline (tool and proof) | VidTSX today | Note |
|---|---|---|---|
| **Script** | | | |
| Plan and drafts to final script v4 | Claude Code plus his own edit; `V18\script\plan.md`, `script.md` and drafts | Partly: one script text per project plus `get_script` | Writing happens outside |
| Narration scripts per chapter (scenes, voice tag, SAY map, direction, settings) | `V18\script\ai-test.md`, `ai-test-v2.md`, `skills-plan.md`, `build-ship.md` (narrate.py format) | No | The script has no scene structure |
| Facts files from his real sessions | `V18\work\*-facts.md` (5 files) | Yes (inferred): project notes, `list_notes` / `read_note` | Nothing checks shots against them |
| **Voice** | | | |
| Cloned-voice narration, one take per scene, with word times | `YT\tools\narrate.py` (`eleven_v4`, voice HASAN-LWH, 0.70/0.80/0.60, seed 7); `V18\voice\<chapter>\manifest.json`; 35 scenes | No: only local voices through the agent tool `text_to_speech` and the Voice AI Tester | 100 % of the sound |
| Word check of each take (script against heard) | narrate.py plus AssemblyAI; `scene-NN.asr.json` | Partly: `transcribe_asset` gives words, nothing compares them to the script | |
| Listen, re-roll, lock, re-voice a chapter | `YT\tools\editor\voice_server.py`; `V18\voice-lab\*\lab.json`; `V18\voice\ai-test-v2\` (5 new takes) | No | |
| **Avatar / clone** | | | |
| Face clips driven by the narration audio | `YT\tools\heygen_avatar.py` (Avatar 6, 1080p, 25 fps); `V18\avatar\*\avatar.json`; 15 clips, $16.40 | No | |
| Reuse the old face on the new voice (copy, delay 1.407 s); placeholder face | `V18\avatar\ai-test-v2\README.json` | Yes: a video clip at a later start, an image clip as placeholder | |
| **Footage and transcript** | | | |
| Synthetic master: scene audio plus face clips on one 30 fps clock, fixed 0.4 s gap | `YT\tools\avatar_master.py --gap 0.4` | Partly: audio-lane clips plus muted face clips; no "lay N takes with a gap" action | 35 takes to place |
| Word transcript on the master clock | `V18\work\<chapter>-transcript.json`, `edited-transcript.json` (1,587 words) | Yes | |
| Real page captures with per-word rectangles (YouTube, GitHub) | Playwright `V18\work\capture\capture-yt.mjs`, `capture-gh.mjs` | Partly: `capture_webpage` / `capture_scripted` stills at 2×; no text rectangles | |
| App screenshots, logos, flag, cast art, music bed | `YT\media\projects\video-18\`, `YT\media\library\` | Yes | |
| **Cutting** | | | |
| Cuts | None: scripted speech (inferred from no `polish.json`) | Not needed | |
| **TSX shots** | | | |
| 35 shots plus 19 helper files, every reveal on its word, built by parallel builder agents (8 in Phase B); four shots sent back | `YT\remotion\src\shots\video-18\`; `V18\work\phase-b\BRIEF.md` | Partly: `generate_tsx_shot`, one per call, up to 10 per pass; no parallel builders or orchestrator | |
| Shared component library plus per-section kits | `YT\remotion\src\lib\` (stage, kinetic, pip, device-frames, reveal-box and others) | Partly: `@vidtsx/kit` is smaller, no project-level kit (ledger G5) | |
| Shot-owned media: 80 `staticFile()` calls in 29 files, mostly behind constants | Same folder | Partly: `assetRefs` works; import attaches literal calls only (ledger G3) | Import not tested |
| Video inside a shot (2 places) | `V18THook1.tsx:195`, `V18BS1722Kit.tsx:328` | Yes | |
| Packages: react, remotion, lucide-react; CSS 3D only | Imports in the folder | Yes | |
| Shots that continue across a cut on one clock (7 matched cuts) | `<Sequence from={-N}>` plus shared world files | Partly: works inside TSX; clocks are hand constants, nothing checks them | |
| One badge style rolled over 8 shots | `YT\remotion\src\lib\signal-tag.tsx` | Partly: per-shot edit only | |
| **Compositing** | | | |
| Cutaway: 21 shots, 451.9 s | `V18\work\timeline.json`; `YT\tools\bake.py` | Yes | |
| Split (face cropped into a 300×420 box at 1588,628; zoom 1.25; alpha shot on top): 14 shots, 156.4 s | Timeline `master_box`, `master_crop_*`; `YT\remotion\src\lib\pip.tsx` | Partly (G1): works while the shot is opaque outside the hole; no crop, no control to author it | Opacity outside the hole is inferred |
| Overlay 0, insert 0 | Timeline | Not needed | G2 not exercised |
| **Retiming** | | | |
| Move 5 shots onto the new takes, each cue re-anchored word by word | `V18\work\retime-v3\BRIEF.md`, `word-map.md`; 4 builder agents | No: shots carry baked timings | Ledger: "a shot cannot see the words" |
| Shift every later shot | `V18\work\retime-v3\regen_timelines.py` | Yes: ripple | |
| **Sound** | | | |
| Sound effects | None | Not needed | G4 not exercised |
| Music bed under the whole video, ducked under the voice | `YT\tools\mix_music.py --bed tech-pulse` | Partly: gain and fades; no ducking | |
| Delivery loudness −14 LUFS / −1.5 dBTP, two-pass | ffmpeg loudnorm | No: loudness is only normalized for library sounds | |
| **Captions** | | | |
| Caption track | None; the words are kinetic type inside the shots | Not needed | |
| **Quality checks** | | | |
| Stills at every cue plus contact sheets | `YT\remotion\scripts\qa-frames.mjs`, `YT\tools\contact_sheet.py` | Partly: the builder checks stills of shots it builds; nothing for the assembled timeline | |
| Centring and corner-window clearance | `YT\tools\center_check.py`; 411 stills, 11 of 30 shots changed | No | |
| Blink scan of rendered shots, chapter bakes and the final file, with accept lists | `YT\tools\scan_flicker.py`; `V18\work\blink-accept*.json` | Partly: the builder's purity check catches one cause before render; nothing scans an export | |
| Frame count and audio/video start check (a 21 ms offset found and fixed) | ffprobe plus remux | Yes: post-export sync check | |
| **Review rounds** | | | |
| Timed notes and drawings on the video, replies, done marks | `YT\tools\review\`; `V18\output\ai-test-voice-v2.review.json` (3 notes, 1 drawing) | No | |
| Round log with open decisions; every version kept | Edit plan; `V18\output\*` | Partly: notes and shot versions; no saved undo history | |
| Chapter-only review builds | `ai-test-watch-r2.mp4`, `ai-test-voice-v3.mp4` | Partly (inferred): `export_project` takes no range | |
| **Export and delivery** | | | |
| Render each shot, bake chapters with a segment cache, join chapters | `render-all.mjs --scale=1`; `bake.py --fast` | Yes: one timeline, three export engines | |
| Deliver 1080p30, AAC 256k 48 kHz, faststart | Edit plan "Full video v3" | Yes | |
| **Packaging** | | | |
| Titles, thumbnails, upload, Notion | Not done yet for this video | Not assessed | |

## 3. What is missing, ranked by how much of video-18 depends on it

1. **Voice from the script in his cloned voice** (new). All 608 s of sound.
2. **Shots that follow the words and can be retimed** (ledger, short-02). All
   35 shots are cued to word times; v3 moved 5 shots (124 s) by hand.
3. **Shot building at this level** (G3, G5, kit coverage). All 35 shots.
4. **Review with timed notes and drawings** (new).
5. **Render checks** (new). Blink scan on 35 shots, 3 bakes and 2 finals;
   centring changed 11 shots.
6. **Music ducking and delivery loudness** (new).
7. **Corner-window authoring** (G1, narrowed). 14 shots, 156.4 s.
8. **AI face generation** (new). 15 clips, about 69 s on screen, $16.40.
9. **Page capture with text rectangles.** About 4 shots.
10. **Laying takes on a clock, chapter-only exports, parallel builders** (new,
    small).

Not exercised by video-18: G2, G4, G6–G10.

## 4. What VidTSX already covers fully

- Word-level transcripts of imported audio.
- Opaque cutaway shots, including video inside a shot (21 shots, 452 s).
- Rippling later clips after a length change.
- The asset library.
- One-timeline export at 1080p30 with faststart and the post-export sync check.

## Notes

- The ledger still calls the video-14 "shot timebase" a blocker, but it is
  built on `release-2.0` (`src/shared/studio/shot-timebase.ts`).
- The skills-plan timeline comment says 16.0 s of face time, but its spans sum
  to 18.0 s; the spans were used.
