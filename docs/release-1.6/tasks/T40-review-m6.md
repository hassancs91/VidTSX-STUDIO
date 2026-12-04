# T40: Review milestone 6

Milestone: M6 · Type: review · Depends on: T36, T37, T38, T39

## What to review
Own-command jobs against plan step 6, its gate, section 5 and decisions D3 and D9. Try to break it: a folder just outside the list, a junction or symlink that points out of a listed folder, a command with `&&`, a script path with `..`, `node -e` after `node script.js` was approved, a program with the same name in another folder, approving through the door or MCP, a command that starts a child that outlives it, a command that prints 500 MB of log, cancel during approval.

## Blocks to check
- [ ] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [ ] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [ ] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [ ] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [ ] No command runs without an approval stored for its folder, program and script
- [ ] A cancelled or failed command leaves no process from its tree running
