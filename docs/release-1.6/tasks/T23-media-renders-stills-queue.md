# T23: Media renders and builder stills go through the queue

Milestone: M4 · Type: build · Depends on: T15, T21

## What to build
The Studio's media renders run as heavy jobs in the queue, and the TSX builder's stills and probes run as light jobs. Nothing in the app renders with Remotion outside the queue any more. Plan step 3.

## Blocks
None

## Done when
- [ ] A Studio media render appears on the Queue screen and obeys the heavy limit
- [ ] Builder stills appear as light jobs and run beside a heavy render
- [ ] A search of the main process finds no direct call to the render engine outside the queue service and the engine itself
- [ ] A media render or still that fails reports its error to the feature that asked for it

## How to test
- Code tests: both callers against a fake queue; a test that fails if a new direct caller of the engine appears.
- App test: start a Studio media job and a TSX build during a long render.

## Needs from you
None
