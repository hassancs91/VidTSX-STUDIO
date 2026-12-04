# T10: Agent renders follow the queue directly

Milestone: M2 · Type: build · Depends on: T08

## What to build
A render started by the in-app assistant is followed inside the main process. When it finishes, the video is filed in the library and the chat is told, even with the window reloaded or the session closed. The old path, where the window reported each state change, is gone. Plan step 1.

## Blocks
Idempotency

## Done when
- [ ] An agent render finishes, the file is in the library with the brand tag, and the chat shows it
- [ ] The window no longer reports render state for agent jobs; reloading the window mid-render changes nothing
- [ ] (Idempotency) The same request sent twice, by a double click or a retry, has the effect of one.
- [ ] A render that finished while its session was closed is filed when the session opens
- [ ] A failed or cancelled agent render marks the job artifact failed or cancelled with its reason

## How to test
- Code tests: filing once on done, no second library entry on a repeated event, the failed and cancelled paths, reconcile on open.
- App test: ask the assistant to render a composition, reload the window mid-render, and find the video in the library.

## Needs from you
None
