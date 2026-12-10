# T27: Review milestone 4

Milestone: M4 · Type: review · Depends on: T22, T23, T24, T25, T26

## What to review
The app's own renders and the tray against plan steps 3 and 4 and their gates. In the packaged build: close the window with a render running and see it finish in the tray; a second launch opens the window; a ready update waits while a job runs. Try to break it: close to tray and quit from the tray quickly, start a second copy while the first is starting, turn the tray setting off while hidden, sign out of Windows during a render.

## Blocks to check
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [x] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [x] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.

## Review (worker 41, 2026-12-08, on 75ba1e07)
Read: every M4 source file (background/*, updater install path, attached jobs / queue door / queued work, flow-render, media/remotion-render, shot-stills, builder stills, Settings > Background, UpdateInstallConfirm, flow screen notice) against plan steps 3 and 4 and CLAUDE.md's rules.
Live (built dev app, own profiles under D:	mp-w41, all deleted): Settings > Background at 1440x900 and 800x600 (fits, dev note shows, Start minimized greyed); the tray's update entry with a render running: confirm then "Work is still running" at both sizes (fits); close to the tray then tray Quit at once with a render running ("Quit anyway") exits in about 2 s; a flow render waiting on the flow screen at both sizes (at 800x600 the reason is shortened with the full text in a tooltip and Start now visible, the T114 pattern); a user start right after a start by Windows with Start minimized (T119, window stayed hidden 30 s).
Not done: packaged build (C: 17 GB, D: 12 GB free; workers 39 and 40 ran the packaged gate checks), sign-out during a render (not allowed on this laptop), registration with Windows (T116).
Findings: T117 (medium-low) quit / update words promise a restart attached work never gets; T119 (medium-low) a user start during a minimized start by Windows is lost; T118 (low) unknown update failures show raw text; T120 (low) uninstall leaves the Run entry.
Box "Every rule ... holds" stays open: (Error handling) T118, plain truthful messages T117, T25's user-start rule T119.
Box "Every rule ... holds" ticked by worker 42 (2026-12-08): T117, T118, T119, T120 fixed and their tests pass; npm run check passes every step except T93's dependency-scan ids. T25's own boxes 1-2 still wait on T116.
