# T77: MOSS-Image's hard floors refuse the wrong machines

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low-medium (wrong refusals and a wrong pass on real hardware)

## What is wrong
Found by review T05, against T04's own measurements (`docs/release-1.6/moss-image-measurements.md`).
1. The 16 GB RAM floor applies whatever the card. The measurements show the RAM need depends on the memory plan: with nothing moved off the GPU (12-16 GB cards) sd-cli peaked at 1.08 GB of RAM on the T4; only the encoder-on-CPU and offload plans hold 5.5-9.7 GB. A machine with a 16 GB card and 8 GB of RAM is refused ("can't run on this computer") although the measured run needs about 1 GB.
2. `FLOOR_SLACK_GB = 1` in `src/shared/model-library/fit-floor.ts` lets a 5 GB card through the 6 GB GPU floor (5 + 1 is not under 6), although the floor is presented as a measured minimum. The slack exists for RAM reporting (15.8 GiB on a 16 GB machine); a 6 GB card reports 6.0.

## What a fix must achieve
The RAM floor follows the plan the card will run (or is set from the smallest measured RAM need of a plan that fits the card), so a large card is not refused on RAM it does not use. The GPU floor's slack no longer admits a card a whole GB below the measured minimum. Generate on a refused machine still names what is missing.

## Done when
- [x] A 16 GB card with 8 GB of RAM is not refused; a 6 GB card with 8 GB of RAM still is
- [x] A 5 GB card is refused with the GPU floor's message; a card reporting 5.8-6.0 GB is not
- [x] The expected-failure marks on "does not refuse a 16 GB card on 8 GB of RAM (the all-on-GPU plan measured ~1 GB of RAM)" and "refuses a 5 GB card under the measured 6 GB GPU floor" (`src/shared/model-library/fit-floor-review.test.ts`) are removed, and the tests pass.

## Result (worker 13)
- `fit-floor.ts`: separate slacks, 1 GB for system memory (15.8 GiB on a 16 GB machine) and 0.25 GB for the graphics card (a 6 GB card reports 5.8-6.0; a 5 GB card is refused). New `HardFloor.ramFloorWaivedAtVramGB` (default = `minRamGB`): from that card size nothing moves off the GPU, so the RAM floor does not apply. Unknown GPU keeps the RAM floor.
- MOSS sets `ramFloorWaivedAtVramGB: 12` (`FAMILY_REQUIREMENTS.moss`, carried by `hardFloorFor`): the plan keeps the encoder on the GPU from 12 GB, measured 1.08 GB of RAM on the T4.
- Tests: fit-floor.test.ts (16/12 GB card on 8 GB RAM passes; 6/8 GB card on 8 GB RAM refused; 5 GB refused with the GPU message, 5.8/6.0 pass; refusal names both), sdimage-preflight-moss.test.ts updated (card fit + Generate on a 15 GB card with 7.8 GB RAM runs; on an 8 GB card refused naming system memory). Both T77 review tests pass with the expected-failure marks removed.
