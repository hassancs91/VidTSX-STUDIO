# T32: Cancel rights, safe retries and the waiting cap

Milestone: M5 · Type: build · Depends on: T29

## What to build
An outside caller can cancel only jobs that came from outside, never one the user started in the app. A caller that sends the same request id twice gets the same job back, so a retry after a lost reply does not render twice. A caller may have at most 100 jobs waiting. Plan step 5, decision D10.

## Blocks
Idempotency

## Done when
- [x] Cancel on an outside job works, waiting or running
- [x] Cancel on an in-app job gets 403 and the job carries on
- [x] Cancel on an unknown id gets 404; cancel on a finished job gets 409
- [x] (Idempotency) The same request sent twice, by a double click or a retry, has the effect of one.
- [x] A repeated request id with a different body gets 409
- [x] The 101st waiting outside job is refused with 429, and it is accepted again once one starts

## How to test
- Code tests: each status code above, the request-id table, the cap at 100 and 101.
- App test: a script submits the same request twice and gets one job; it tries to cancel a TSX Creator render and is refused.

## Needs from you
None
