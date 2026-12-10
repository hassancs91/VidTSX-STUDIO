# T19: Start now

Milestone: M3 · Type: build · Depends on: T14, T18

## What to build
When the user is in a hurry, Start now makes a waiting job begin at once, over the limit and even while the queue is paused. The button is on every waiting row of the Queue screen, whatever the job's source, and on the screens that submit renders (Studio, flows, TSX Creator). It is an action for the person at the app only. Plan step 2, decision D6.

## Blocks
None

## Done when
- [x] Start now on a waiting job starts it while another render is running
- [x] It works on a job whose source is outside, and on a paused queue
- [x] The cores are shared again across everything that is now running
- [x] Start now on a job that is already running or finished does nothing
- [x] No IPC channel reachable from outside the app and no door call can force a job; a test lists the door's calls and finds none
- [x] A job waiting for approval (step 6) cannot be forced; the button is not offered

## How to test
- Code tests: the over-limit start, core sharing after it, the paused-queue case, the refused states.
- App test: limit at 1, one render running, three waiting; force the third and watch both run.

## Needs from you
None
