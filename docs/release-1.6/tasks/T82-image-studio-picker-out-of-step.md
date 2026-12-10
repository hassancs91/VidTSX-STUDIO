# T82: Image Studio's model picker is out of step with the model library

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (MOSS-Image looks missing after its one-click "Download files"; MOSS is offered in Edit mode)

## What is wrong
Found by review T05 (worker 12, in the real app on its own profile, no generation).
1. `useImageModels` (`src/features/image-studio/hooks/useImageModels.ts`) loads the local models once and reloads only on `vidtsx:image-providers-changed` and `vidtsx:image-model-params-changed`. Nothing fires when the model library changes. Seen: with MOSS-Image's tokenizer missing, Image Studio was opened (picker: SD 1.5 only); the tokenizer was put back and AI Models > Rescan showed MOSS "Ready", yet the picker still listed only SD 1.5 until the page was reloaded. The same happens after T02's "Download files" or a catalogue download finishes, because every visited screen stays mounted.
2. `ControlPanel.tsx` passes the same text-to-image list to every mode, so in Edit mode the picker offers MOSS-Image (text-to-image only, decision D1) and "Edit Image" is refused only after the click ("does not support image-to-image").

## What a fix must achieve
A change to the image model library (rescan, download or companion download finished, import, delete) reloads Image Studio's picker without a restart. Edit mode lists only models that support image-to-image (and says so when none do); Generate mode keeps today's list.

## Done when
- [ ] After "Download files" or Rescan in AI Models, Image Studio lists the newly ready model without a restart (checked in the real app)
- [ ] Edit mode does not offer MOSS-Image; a test covers Edit with and without an image-to-image model
- [ ] The expected-failure mark on "reloads when the image model library changes" (`src/features/image-studio/hooks/useImageModels-review.test.ts`) is removed, and the test passes. (The fix may use another signal than the window event the test dispatches; the test then dispatches that signal, keeping its point.)
- [ ] The expected-failure mark on "Edit mode offers only models that support image-to-image" (same file) is removed, and the test passes (a behavioural test may replace this source check).
