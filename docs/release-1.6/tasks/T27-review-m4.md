# T27: Review milestone 4

Milestone: M4 · Type: review · Depends on: T22, T23, T24, T25, T26

## What to review
The app's own renders and the tray against plan steps 3 and 4 and their gates. In the packaged build: close the window with a render running and see it finish in the tray; a second launch opens the window; a ready update waits while a job runs. Try to break it: close to tray and quit from the tray quickly, start a second copy while the first is starting, turn the tray setting off while hidden, sign out of Windows during a render.

## Blocks to check
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
