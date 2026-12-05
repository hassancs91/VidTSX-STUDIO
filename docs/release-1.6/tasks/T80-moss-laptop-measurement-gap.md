# T80: The laptop time on the MOSS-Image card is from a run with no memory record and an old plan

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (T04 "done" condition only partly met; the card may misstate the time)

## What is wrong
Found by review T05. T04's first box asks for time, peak VRAM and peak RAM of one run on the 6 GB laptop. `docs/release-1.6/moss-image-measurements.md` cites T02's clean run (273.5 s) for the card, but that run recorded neither GPU nor RAM, nor which sd-cli build ran. It also predates T04's MOSS compute profile: the app now plans "encoder on the CPU + tiled decode" for a 6 GB card, a plan never timed on the laptop. The only laptop run with memory figures (T01) took 13.1 minutes, over the plan's 10-minute line, under load. The plan's gate setting (`--offload-to-cpu`) was not run on the laptop. No code test is attached: this is a measurement task.

## What a fix must achieve
One clean laptop run at the defaults with the plan the app now picks for a 6 GB card, with time, peak GPU, peak RAM and the sd-cli build recorded in the measurements file. The card's laptop time comes from that run, and the "needs 12 GB" rule is re-applied to it.

## Done when
- [ ] The measurements file has the new laptop run with time, peak GPU, peak RAM, build and flags
- [ ] The card's laptop time matches that run; if it is over 10 minutes the entry is labelled "needs 12 GB" as the plan says
- [ ] `npm run check` passes
