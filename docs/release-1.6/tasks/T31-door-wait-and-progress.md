# T31: Wait for a job and follow its progress

Milestone: M5 · Type: build · Depends on: T29

## What to build
A caller can wait for a job: the call returns as soon as the job ends, or after 60 seconds with the current state, and the caller asks again. A caller can also open a live stream that sends progress and state changes as they happen. Plan step 5.

## Blocks
Realtime updates

## Done when
- [x] Wait on a running job returns within a second of the job ending, with its final state
- [x] Wait returns after 60 seconds at most with the current state when the job is still running
- [x] Wait on a job that already ended returns at once
- [x] The stream sends progress, state changes and the final result for a job
- [x] (Realtime updates) A change made in one window appears in another within seconds without a refresh, and the connection recovers after it drops.
- [x] Wait or stream for an unknown id gets 404; closing the stream leaves no listener behind

## How to test
- Code tests: the wait timeout with a fake clock, the stream's events in order, reconnect, listener cleanup.
- App test: a script waits on one job and streams another to the end.

## Needs from you
None
