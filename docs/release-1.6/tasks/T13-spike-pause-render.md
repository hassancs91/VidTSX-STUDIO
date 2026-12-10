# T13: Spike: can a running render be paused?

Milestone: M3 · Type: build · Depends on: T12

## What to build
A short experiment, not a feature. It finds out whether a render that is already running can be paused and resumed by suspending its browser and ffmpeg processes, with the stall guard and the frame timeout held while it is paused. The answer decides whether T20 is built. Plan step 2, spike.

## Blocks
None

## Done when
- [x] A real render is paused for ten minutes and resumed, by a script kept under `scripts/`
- [x] The result is written to `docs/release-1.6/pause-spike.md`: PASS or FAIL, what was measured, and what broke if it failed
- [x] PASS means the paused render has the same frame count as an unpaused render of the same job and matching frames at 20 sampled positions
- [x] The stall guard and the frame timeout did not fire during the pause
- [x] (n/a, PASS) On FAIL, T20 is set to `skipped` in the index with the reason, and the plan's step 2 says 1.6.0 ships queue pause only

## How to test
- Code tests: none; this is a measurement.
- App test: the pause run and the compare, on a 60-second 1080p composition and on one Studio export.
- Remotion's ffmpeg is a stripped build; check `-muxers` and `-filters` before writing a compare pipeline.

## Needs from you
None
