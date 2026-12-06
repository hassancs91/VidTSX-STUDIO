# T84: A truncated MOSS model or tokenizer shows "Ready", then a generic "sd-cli exit code 1" error

Milestone: M1 · Type: fix · Depends on: none · Seriousness: medium (the user is told nothing useful and cannot recover without guessing; breaks the Error handling rule)

## What is wrong
Found by review T05 (worker 15, 2026-12-06, real app on the Vagon T4, pinned CUDA sd-cli master-1106-532d2c1). The original files were moved aside and truncated copies put in their place.
1. **The library does not notice.** With `MOSS-Image-SFT-Q4_0.gguf` cut to 1.5 GB (catalogue size 3,327,400,800) or `tokenizer_qwen3.5.json` cut to 1 MB (catalogue size 19,989,325, sha256 known), Rescan shows MOSS "Ready" with no issue.
2. **Generate shows a raw, useless message.** Image Studio shows "Image generation failed (sd-cli exit code 1). See details for the sd-cli output." There are no details on the screen, and the message does not name the broken file or say to re-download it. The pinned sd-cli prints `tensor '...' extends beyond its model file` / `get sd version from file failed` (truncated model) and `failed to load tokenizer '...': [json.exception.parse_error.101] ...` (truncated tokenizer); `CORRUPT_PATTERNS` in `src/local-image-engine/sd-cli-failure.ts` only knows older sd.cpp messages (the unit fixtures were written from those, which is why review worker 11 saw them pass).
3. **The log has no detail.** `LocalSdProvider` and `ImageHandlers` log only the same one-line message; sd-cli's output (`SdCliError.details`) is not logged anywhere.

## What a fix must achieve
A model or companion whose size differs from its known catalogue size is flagged by the scan (not "Ready") with a plain "incomplete, download it again" message and a way to re-download. If sd-cli still fails on a broken file, the user sees a plain message naming the file (model, encoder, VAE or tokenizer) and what to do, and the log keeps sd-cli's output tail.

## Done when
- [x] A scan test: a model and a companion shorter than their catalogue size are not ready and carry an issue naming the file
- [x] The sd-cli output tail is in the log entry of a failed generation (test)
- [x] The expected-failure mark on "a truncated model file is classified as corrupt-model" (`src/local-image-engine/sd-cli-failure-pinned-review.test.ts`) is removed, and the test passes.
- [x] The expected-failure mark on "a truncated tokenizer is classified as a corrupt file and named" (same file) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
The library scan flags a catalogue model or companion shorter than its catalogue size (`incomplete-file` issue, `src/main/services/model-file-integrity.ts`; only "shorter", only the preferred file name, so a slightly-off catalogue size never locks out a good file). The row reads "Incomplete", names the file and how much of it is there, and "Download again" re-fetches the cut files over themselves (`downloadModelCompanions` now also re-fetches a cut catalogue model). Generate on a cut file names it (`resolveInstalledModel`). `classifySdCliFailure` knows the pinned sd-cli's messages and names the broken file (model / tokenizer / VAE / text encoder). `LocalSdProvider` logs sd-cli's output tail (`outputTail`, last 4000 characters) with every failed generation.

## Re-check on the Vagon GPU machine
- Re-run the truncated-model and truncated-tokenizer probes in the real app: the card must read "Incomplete" with an "Incomplete model file / tokenizer" line and "Download again"; with the scan bypassed (e.g. a custom sidecar model), Generate must name the broken file; the app log must hold sd-cli's output tail (`outputTail`).
