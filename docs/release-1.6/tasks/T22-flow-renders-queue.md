# T22: Flow renders go through the queue

Milestone: M4 · Type: build · Depends on: T21

## What to build
A render that a flow starts is a job in the same queue. It appears on the Queue screen with the flow's name as its source, obeys the limits, and the flow waits for it and carries on with the finished file. Plan step 3.

## Blocks
None

## Done when
- [ ] A flow that renders shows its render on the Queue screen with source "flow" and the flow's name
- [ ] With the limit at 1 and a render already running, the flow's render waits its turn and the flow then finishes
- [ ] Cancelling the job from the Queue screen fails the flow step with a plain message
- [ ] A flow render that fails reports the render error in the flow's result
- [ ] While the flow's render waits, the flow screen shows it with Start now (T19: `WaitingRenderNotice` from the render-queue feature)

## How to test
- Code tests: the flow render step against a fake queue (done, failed, cancelled).
- App test: run a built-in flow that renders while a TSX Creator render is running.

## Needs from you
None
