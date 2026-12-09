# T41: Review the whole app against the plan

Milestone: M6 · Type: review · Depends on: T40

## What to review
Everything from steps 1 to 6 together, against the whole plan and every decision D2 to D10. Run each step's gate again in the packaged build. Then mix them: an in-app render, a flow render, an outside render and an own-command job in one queue with the limit at 1; pause, reorder, force one, close to tray, quit and relaunch. Run the 1.5.3 regression too: one MOSS-Image picture and one picture from another family. Read the plan line by line and mark anything built differently.

## Blocks to check
- [ ] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree.
- [ ] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [ ] Every gate in plan section 4 passes in the packaged build
- [ ] A 1.5.3 profile with a waiting queue opens in 1.6.0 with its jobs intact
- [ ] With the door off and the tray setting off, the app behaves as 1.5.3 did when the window closes
