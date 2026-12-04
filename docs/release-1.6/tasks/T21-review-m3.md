# T21: Review milestone 3

Milestone: M3 · Type: review · Depends on: T14, T15, T16, T17, T18, T19, T20

## What to review
Queue options against plan step 2 and its gate: three queued jobs with the limit at 1 run in priority order; pause holds the second; Start now runs a fourth beside the first; a still runs beside a heavy render; a job under the disk floor waits and shows why. Try to break it: change every setting while jobs run, force five heavy jobs at once, reorder during a start, pause and resume quickly many times, type bad values into every new setting. If T20 was skipped, confirm the screen says only the queue can be paused.

## Blocks to check
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
