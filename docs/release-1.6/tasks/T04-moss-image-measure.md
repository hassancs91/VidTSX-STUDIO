# T04: Measure MOSS-Image and set its limits

Milestone: M1 · Type: build · Depends on: T02, T03

## What to build
MOSS-Image is measured on real hardware, and what the user sees comes from those numbers: the time on the model card, the VRAM and RAM floors, and whether it is recommended for small cards. Plan step 0, gate.

## Blocks
None

## Done when
- [ ] One 1024×1024 image at the defaults with offload is timed on the 6 GB laptop and on the GPU machine; time, peak VRAM and peak RAM are recorded in `docs/release-1.6/moss-image-measurements.md`
- [ ] The family's VRAM and RAM floors are set from the measured peaks
- [ ] The model card shows the measured time
- [ ] If the laptop took more than 10 minutes, the entry is labelled "needs 12 GB" and is not recommended on cards under 12 GB
- [ ] On a machine below the floors, Generate is refused with a plain message that names what is missing

## How to test
- Code tests: the fit result for the new floors at 4, 6, 8, 12 and 16 GB.
- App test: the two measured runs. Use the launcher at normal priority on the GPU machine (the default task priority makes the engine about ten times slower).
- If T03 was skipped, record the laptop only and say so in the measurements file and on the card.

## Needs from you
T03
