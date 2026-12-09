# T15: Light jobs run beside a heavy render

Milestone: M3 · Type: build · Depends on: T14

## What to build
A quick still does not wait behind a long render. Stills and builder probes are light jobs with their own limit of 2 at once. Everything else, including low-resolution video previews, is heavy. Plan step 2.

## Blocks
None

## Done when
- [ ] A still asked for during a heavy render starts at once and finishes while the render carries on
- [ ] A third light job waits until one of the two running light jobs ends
- [ ] A heavy job never takes a light slot, and a light job never takes a heavy slot
- [ ] The Queue screen marks a job as light or heavy

## How to test
- Code tests: lane selection by job kind, both limits, mixed queues.
- App test: start a long render, ask for three stills, watch two run and one wait.

## Needs from you
None
