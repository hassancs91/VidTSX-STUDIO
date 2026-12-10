# T12: Review milestone 2

Milestone: M2 · Type: review · Depends on: T08, T09, T10, T11

## What to review
The queue in the main process against plan step 1 and its gate. Run the full regression: a TSX Creator render, a Studio export on each engine, an agent render that files into the library, cancel, retry, kill mid-render, kill twice. Try to break it: add ten jobs fast, cancel the running job while the next is starting, close and reopen the window during a render, open a 1.5.3 queue database. Confirm nothing in the window still decides what starts.

## Blocks to check
- [ ] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree. — does not hold: T97 (finished renders in render_queue AND render_history; "cleared" kept in the window's localStorage)
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all. — does not hold: T102 (agent-service.ts 414 -> 472 lines). The new render-queue/ files are each one job, all under 300 lines.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen. — does not hold for the Queue screen's list: T97 (RenderScreen merges history and the dismissed set in screen code). Main's scheduler, store and recovery are separate and tested without Electron.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password. — does not hold: T101 (queue listener errors dropped unlogged). Queue, start, cancel, end and failure are logged with the job id; no secret seen in these log lines.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work — does not hold: error handling (T100 raw engine text and stack on the row; T95 a damaged database gives no window and no message), input validation (T96 composition id unchecked in the default file name), screen states (T95 the Queue error state cannot be reached; no test forces the loading state), separation and data (T97), logs (T101), modularity (T102). SQL: every value bound, column names fixed. HTTP codes / secure defaults: no HTTP surface in M2. Accessibility: notice has role=alert, buttons are named; no automated scan run.
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
  — does not hold: T103 (no minimum window size; at 200x200 the Queue screen is cut off), T95 (error state unreachable). Queue screen opened in the built app at 1440x900 (ten rows, rendering/queued/done/cancelled) and 800x600 (empty state): nothing overflowed, text readable.

## Result (worker 26, 2026-12-07)
- `npm run check`: types, unit tests (753 files, 7392 tests), secret scan and smoke (5 app tests: TSX Creator queue + reload + second window + failure + cancel refusal + retry + restart, Studio export on every engine, agent render filed, kill / kill twice / quit) PASS; dependency scan FAIL only on the two tar advisories (T93).
- Tried to break it in the built app on isolated profiles: ten jobs submitted in 27 ms ran one at a time and all ended; cancelling the running job and then the next one just as it started left both cancelled and the rest done; a normal quit mid-render left no render process running (but counts as a close, T98); clearing finished rows through main left them on screen (T97); a damaged render.db stopped the app opening (T95); minimum window size is 0x0 (T103). Code read: no scheduling left in RenderQueueContext (it lists, subscribes and sends commands); old render:start / queue:save channels are gone.
- Findings, most serious first: T94, T95, T96 (medium), T97 (medium-low), T98, T99, T100, T101, T102, T103 (low). Each has an expected-failure test.
- Not done: an automated accessibility scan; a packaged-build run; a real TSX Creator click-through (the app tests submit with its exact fields through the preload API).

