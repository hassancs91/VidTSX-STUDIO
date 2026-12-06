# T85: A long prompt makes MOSS-Image about four times slower per step, with no warning

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (correct picture, but a 10,000-character prompt can turn the card's "~5.5 min" into 20+ minutes with nothing on screen saying why)

## What is wrong
Found by review T05 (worker 15, 2026-12-06, real app on the Vagon T4, app plan for a 15 GB card). Same seed, 1024x1024, 12 steps:
- prompt of 48 characters (1344x768, about the same pixel count): 85 s, about 5.5 s per step;
- prompt of 8,000 characters (accepted; the cap from T76 is 10,000): 341 s, about 28 s per step. The picture was correct.
MOSS-Image feeds every prompt token from the Qwen3.5 encoder into the transformer's attention, so cost grows with prompt length. At the default 50 steps an 8,000-character prompt would take roughly 20-25 minutes. Image Studio shows no hint, and the card's time assumes a short prompt.
This can only be shown on a GPU; no unit test is attached.

## What a fix must achieve
A user who writes a long prompt for MOSS-Image learns before Generate that it will be much slower (or the family caps the prompt at a length that keeps the measured time honest). Short prompts are unchanged.

## Done when
- [x] A test covers the hint (or cap) for a long MOSS prompt and its absence for a short one and for other families

## Fix (worker 17, 2026-12-06)
Local MOSS-Image models carry `slowWithLongPrompt` (set by `LocalSdImageProvider`, passed through `imageModels`). Image Studio shows a hint under the prompt box from 1,500 characters: "Long prompt (N characters): this model gets slower as the prompt grows. Expect about X× the usual time." X comes from the two T4 measurements, linear (48 chars ≈ 1×, 8,000 ≈ 5×), in `src/features/image-studio/services/long-prompt-hint.ts`. Short prompts and other models show nothing. The prompt cap is unchanged.

## Re-check on the Vagon GPU machine
- Time a long-prompt (about 8,000 characters) MOSS image after the fix, record it in docs/release-1.6/moss-image-measurements.md, and check the hint's estimate against it (adjust the factor in long-prompt-hint.ts if it is off). Look at the hint in Image Studio at 1440x900.

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- Hint PASS on screen: Image Studio, MOSS selected, 8,000-character prompt → "Long prompt (8,000 characters): this model gets slower as the prompt grows. Expect about 5× the usual time. Shorten the prompt to keep it fast." under the prompt box; readable at 1440x900 and 960x600, no overflow.
- Estimate FAILS: re-timed in the installed app (warm cache, 1024², seed 42, nothing moved): 12 steps 90.1 s (80 characters) vs 120.5 s (8,000 characters, twice); 4 steps 38.2 s vs 49.7 s. Per step 6.5 s vs 8.85 s (≈ 1.4×), ≈ 336 s vs ≈ 457 s at 50 steps. Worker 15's 28 s per step did not reproduce. Recorded in docs/release-1.6/moss-image-measurements.md; new task T91.
