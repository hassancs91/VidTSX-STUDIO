# Studio export: output folder and export speed

> Status: **PLANNED 2026-12-13, nothing built. Wait for Hasan's go.**
> Continues `docs/studio/EXPORT_OUTPUT_OPTIONS_PLAN.md` (resolution, quality,
> source). Two new options in the same Export dialog, same for a full and a
> range export, same for every export engine.

## What Hasan asked for

1. Choose the folder an export is saved to.
2. Export at a different speed, for example 1.25×.

## 1. Output folder

### Today

Every export goes to the app's output folder (Settings › General,
`getOutputFolder()` in `src/main/services/settings.ts`). `EditorShell.handleExport`
submits the job with no `outputPath`, so `submitRenderJob`
(`src/main/services/render-queue/index.ts`) builds the default path and steps
around a file or job that already has the name (`uniqueOutputPath`). The
dialog has no say.

### Plan

- **Dialog.** A "Save to" row in `ExportOutputSection.tsx`: the folder
  (shortened, full path in the tooltip) and a Change button. The button calls
  the folder picker that already exists (`handleDialogOpenFolder` in
  `src/main/ipc/settings-handlers.ts`), so no new picker channel.
- **Queue request.** Add `outputFolder?: string` to `RenderQueueSubmitRequest`
  (`src/shared/ipc/types/render.ts`). The window sends a folder, never a full
  path, so main keeps naming the file and keeps the free-name step, which it
  skips when a full `outputPath` is given. `submitRenderJob` uses it where it
  uses `extras.defaultFolder ?? getOutputFolder()` today.
- **Validation in main** (`render-queue/validate-submit.ts` plus a check at
  submit): a string, absolute, within the path length limit, exists or can be
  created, is a folder. A bad folder returns a plain message and the job is
  not stored.
- **Retry.** `freshOutputPath` (`render-queue/index.ts`) rebuilds the path
  from the app default, so a retried export would move back without saying
  so. It must use the folder of the job's own `outputPath`.
- **Memory.** `project.settings.export.folder` (`StudioProjectSettings.export`
  in `src/shared/types/studio.ts`), beside resolution, quality and source.
  When the remembered folder is gone at the next opening, the dialog shows
  the app default and one line saying the old folder was not found.
- **No change needed:** the disk-space guard reads the drive from the job's
  output path (`render-queue/disk-guard.ts`), and `runStudioExport` already
  creates the folder and fails with a plain message when it cannot.

### Tests

- Submit with a good folder: the job's path is inside it, with a free name.
- Submit with a bad folder (relative, too long, a file): refused, not stored.
- Retry keeps the job's folder.
- Dialog: the remembered folder is shown; a missing one falls back with the note.

## 2. Export speed

### The constraint that decides the design

The ffmpeg that ships with Remotion is a stripped build. Checked 2026-12-13
on `node_modules/@remotion/compositor-win32-x64-msvc/ffmpeg.exe`: it has
`atempo` and `asetpts` (audio) and no `setpts` (video). A finished file
cannot be sped up afterwards, so the speed goes in before rendering.

### Plan: retime the document

One pure function, `retimeProjectForExport(project, rate)` in
`src/shared/studio/export-retime.ts`:

- Every clip boundary (start and end) is divided by the rate and snapped to
  the frame grid; the length is end minus start. Two clips that touch share
  one boundary value, so they still touch (a transition needs that).
- Video and audio clips get `speed × rate`. `sourceIn` does not change.
- `fadeInSec`, `fadeOutSec` and `transitionOut.duration` are divided by the rate.
- Image clips only get shorter.
- Rate 1 returns the project untouched (the same object).

Clip speed already works everywhere after this point, so nothing downstream
needs a new idea:

| part | why it follows |
|---|---|
| Picture | `serialize.ts` passes `clip.speed` as `playbackRate` |
| Audio | the audio pass (`shared/studio/export-audio.ts`) runs an `atempo` chain, so voices keep their pitch |
| Captions | `caption-words.ts` maps word times through clip speed |
| Fast engine | `export-spans.ts` copies sped clips (slice 4) and slow ones |
| Filter tracks | keyed by source seconds |

### Plumbing

- **Where it runs.** In main, in `createExportEntry`
  (`src/main/services/studio/export-entry.ts`), from a new
  `StudioExportPrepareRequest.speed`. Checked in the handler: a finite number
  from 0.5 to 2. A range export trims first, then retimes. Absent = 1.
- **TSX shots.** A shot has no speed of its own. Reuse the shot timebase
  (`shot-timebase.ts`, `ShotTimebase.tsx`), which already runs a shot on its
  own clock: at rate r the shot runs on `its fps × r`. The retime marks tsx
  clips with the rate and the serializer builds the timebase from it.
- **Dialog.** A Speed select in `ExportOutputSection.tsx`: 0.5×, 0.75×, 1×,
  1.25×, 1.5×, 1.75×, 2×. Beside it the new length, for example
  "10:00 becomes 8:00". `ExportChoice.speed`.
- **Labels.** File suffix `_1.25x` (`exportFileSuffix` in
  `export-source.ts`); a badge on the queue row (`RenderItem.tsx`), with an
  `export_speed` column in the queue store so it survives a restart.
- **Estimate.** The dialog plans spans and counts frames on the retimed
  document, so the estimate and "copies N %" are for what will be exported.
  1.25× renders 20 % fewer frames.

### Risks to settle during the build

1. **Sound or video inside a TSX shot.** Find out how the audio pass treats
   audio a shot plays itself. If it cannot follow the rate, the dialog says
   so for a project that has such a shot.
2. **Fast engine at uneven rates.** Copying was measured at 1.5× and at slow
   motion, never at 1.25× or 1.75×. A span that cannot be copied goes to the
   browser, which is right but slower. One frame-diff run against Standard
   at 1.25× decides.
3. **Sync check.** `sync-probes.ts` skips sped clips, so the check reports
   nothing at a speed other than 1×. The dialog or the report says that.
4. **Animated filters and caption pop-ins** keep their real-time pace.
   Likely right; look at it once.
5. **Very short clips** can snap to zero frames at 2×. The serializer
   already drops a zero-length clip; the retime test pins it.

### Tests and gates

- `export-retime.test.ts`: touching clips still touch, speeds multiply,
  fades and transitions scale, rate 1 is the same object, a range then a
  retime, a zero-frame clip.
- Prepare handler: a bad speed (text, 0, 5, NaN) is refused with a plain message.
- **Gate 1:** speed 1× stays byte-identical to today on both engines
  (the same check the output-options work used).
- **Gate 2:** a 1.25× range export of `video-10-test`: length is the range
  divided by 1.25, the voice keeps its pitch, captions sit on the words, a
  shot plays to its end, and Fast matches Standard in the frame diff.

## Build order

1. **Folder** (about half a day).
2. **Speed** (about a day and a half): retime function and tests, prepare
   field, shot timebase rate, dialog, suffix and badge, the two gates.

Each part can ship alone.

## Open decisions (Hasan)

1. **Speed memory.** Recommended: the dialog always starts at 1×, so a final
   export never goes out sped up by accident. Other choice: remember it per
   project like resolution.
2. **Speed list.** The fixed list above, or also a custom value.
3. **Assistant exports.** Recommended: an export the assistant starts uses
   the project's remembered folder. Other choice: always the app default.

## Rules that apply

The CLAUDE.md "Rules every change follows": input checked in main, plain
messages, a failure case in the tests, UI text by the wording rules in
UI_SPEC.md (no em dashes, no internal names).
