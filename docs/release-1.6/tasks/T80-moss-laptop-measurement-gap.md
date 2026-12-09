# T80: The laptop time on the MOSS-Image card is from a run with no memory record and an old plan

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (T04 "done" condition only partly met; the card may misstate the time)

## What is wrong
Found by review T05. T04's first box asks for time, peak VRAM and peak RAM of one run on the 6 GB laptop. `docs/release-1.6/moss-image-measurements.md` cites T02's clean run (273.5 s) for the card, but that run recorded neither GPU nor RAM, nor which sd-cli build ran. It also predates T04's MOSS compute profile: the app now plans "encoder on the CPU + tiled decode" for a 6 GB card, a plan never timed on the laptop. The only laptop run with memory figures (T01) took 13.1 minutes, over the plan's 10-minute line, under load. The plan's gate setting (`--offload-to-cpu`) was not run on the laptop. No code test is attached: this is a measurement task.

## What a fix must achieve
One clean laptop run at the defaults with the plan the app now picks for a 6 GB card, with time, peak GPU, peak RAM and the sd-cli build recorded in the measurements file. The card's laptop time comes from that run, and the "needs 12 GB" rule is re-applied to it.

## Done when
Adjusted to Hasan's decision below (no laptop run; the original boxes asked for one).
- [x] The MOSS-Image Q4 card shows only the measured T4 time plus a line that 6 GB cards are slower; no laptop time
- [x] The measurements file says why the laptop time is gone and what the card shows; the "needs 12 GB" note matches
- [x] The card text is checked in the built app on a throwaway profile (no generation)
- [x] `npm run check` passes

## Decision (Hasan, 2026-12-05)

Drop the laptop time from the MOSS card. Show only the measured T4 time, plus a line that 6 GB cards are slower. No laptop model run (model tests run on Vagon only). Adjust the "done" boxes to match this decision.

## Proof (worker 14)
- `src/local-image-engine/model-registry.ts`: Q4 hint is now "~5.5 min per 1024² image on a 16 GB T4; 6 GB cards are slower" (T4 run c, 330.4 s, the clean repeat; the old "~6 min" rounded run a). Tests in `model-registry.test.ts`: exact hint, and no "laptop"/"4.6" in it.
- `docs/release-1.6/moss-image-measurements.md` (worktree, copied to the main checkout): laptop section and "What the app does" updated.
- Built app (out/ from `npm run check`), throwaway profile `.vidtsx-temp/release-1.5.3/review14/profile`, CDP port 9341, AI > Image > All models: the card reads "MOSS-Image SFT Q4 (GGUF) · MOSS-Image · 12 GB GPU · CPU offload · Tested · 3.3 GB · ~5.5 min per 1024² image on a 16 GB T4; 6 GB cards are slower". Screenshot `.vidtsx-temp/release-1.5.3/review14/t80-moss-card-1440.png`. App stopped.
- `npm run check`: PASS (types 24/8 = baseline, 7271 passed + 39 skipped, deps 0 serious / 19 allowlisted / 0 stale, secrets 0, smoke PASS). Log `.vidtsx-temp/release-1.5.3/review14/check-w14-t80.log`.

## Needs the Vagon GPU machine
- Optional, not required by the decision: a laptop-class (6 GB) timing of the app's 6 GB plan (encoder on the CPU + tiled decode) with peak GPU/RAM and the sd-cli build, if a 6 GB card time is ever to return to the card. Vagon has no 6 GB card; a T4 run with `--clip-on-cpu --vae-tiling` (run e, 365.8 s) is the nearest existing figure.
