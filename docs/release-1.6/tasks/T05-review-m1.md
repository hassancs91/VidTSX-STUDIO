# T05: Review milestone 1

Milestone: M1 · Type: review · Depends on: T01, T02, T04

## What to review
MOSS-Image against plan step 0 and decision D1. Try: a companion file deleted after download, a truncated model file, a prompt of several thousand characters, a non-square size, cancelling mid-generation, and a second model generating right after. Confirm the other image families still generate (one SD 1.5 image and one FLUX.2 Klein image).

## Blocks to check
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
