# T04: Measure MOSS-Image and set its limits

Milestone: M1 · Type: build · Depends on: T02, T03

## What to build
MOSS-Image is measured on real hardware, and what the user sees comes from those numbers: the time on the model card, the VRAM and RAM floors, and whether it is recommended for small cards. Plan step 0, gate.

## Blocks
None

## Done when
- [x] One 1024×1024 image at the defaults with offload is timed on the 6 GB laptop and on the GPU machine; time, peak VRAM and peak RAM are recorded in `docs/release-1.6/moss-image-measurements.md`
- [x] The family's VRAM and RAM floors are set from the measured peaks
- [x] The model card shows the measured time
- [x] If the laptop took more than 10 minutes, the entry is labelled "needs 12 GB" and is not recommended on cards under 12 GB
- [x] On a machine below the floors, Generate is refused with a plain message that names what is missing

## How to test
- Code tests: the fit result for the new floors at 4, 6, 8, 12 and 16 GB.
- App test: the two measured runs. Use the launcher at normal priority on the GPU machine (the default task priority makes the engine about ten times slower).
- If T03 was skipped, record the laptop only and say so in the measurements file and on the card.

## Needs from you
T03

## Result (worker 10, 2026-12-05)
- Measurements: `docs/release-1.6/moss-image-measurements.md` (also committed in the worktree). Laptop (RTX A3000 6 GB, in-app, encoder on CPU): 273.5 s clean (T02), 787.5 s under other sessions' load (T01), ~3.0 GiB GPU, 9.70 GB sd-cli RAM. T4 (Vagon Planet, CUDA sd-cli, app argv, normal priority): app plan (nothing moved) 376.2 s cold / 330.4 s warm, 11.4 GiB GPU, 1.08 GB RAM; --clip-on-cpu 419.7 s, 6.6 GiB, 5.5 GB; --offload-to-cpu 348.4 s, 4.7 GiB, 8.9 GB; --clip-on-cpu --vae-tiling 365.8 s, 4.1 GiB, 5.5 GB. All pictures correct.
- Floors 6 GB GPU / 16 GB RAM kept, now hard for moss (`hardFloorLabel`, new `src/shared/model-library/fit-floor.ts`): card = wont-fit and Generate refused with "MOSS-Image can't run on this computer: it needs a graphics card with at least 6 GB of memory (yours has 4 GB) [and at least 16 GB of system memory (...)]". Custom moss imports too; unknown hardware never refused.
- New finding: the CUDA whole-image VAE decode needs 2.8 GB, so encoder-on-CPU alone peaks at 6.6 GiB (over a 6 GB card). MOSS now has a measured compute profile (memory-estimate.ts): 6 GB = encoder on CPU + tiled decode, 8 GB = encoder on CPU, 12 GB = tiled decode, 16 GB = nothing moved.
- Card: hint "~4.6 min per 1024² image on a 6 GB laptop GPU, ~6 min on a 16 GB T4" + Tested chip; seen on the built app's All models list (fresh profile, port 9361). Laptop < 10 min, so no "needs 12 GB" label; stays not recommended (DECISIONS).
- Tests: fit-floor.test.ts, sdimage-preflight-moss.test.ts (fit at 4/6/8/12/16 GB, refusals, plans), memory-estimate-moss.test.ts (plan vs measured peaks), registry + catalog-sections hint tests. `npm run check` PASS (.work/check-w10-b.log).
