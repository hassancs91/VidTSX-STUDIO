# T12: Review milestone 2

Milestone: M2 · Type: review · Depends on: T08, T09, T10, T11

## What to review
The queue in the main process against plan step 1 and its gate. Run the full regression: a TSX Creator render, a Studio export on each engine, an agent render that files into the library, cancel, retry, kill mid-render, kill twice. Try to break it: add ten jobs fast, cancel the running job while the next is starting, close and reopen the window during a render, open a 1.5.3 queue database. Confirm nothing in the window still decides what starts.

## Blocks to check
- [ ] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree.
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
