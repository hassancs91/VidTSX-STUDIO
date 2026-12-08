# T40: Review milestone 6

Milestone: M6 · Type: review · Depends on: T36, T37, T38, T39

## What to review
Own-command jobs against plan step 6, its gate, section 5 and decisions D3 and D9. Try to break it: a folder just outside the list, a junction or symlink that points out of a listed folder, a command with `&&`, a script path with `..`, `node -e` after `node script.js` was approved, a program with the same name in another folder, approving through the door or MCP, a command that starts a child that outlives it, a command that prints 500 MB of log, cancel during approval.

## Blocks to check
- [x] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [ ] No command runs without an approval stored for its folder, program and script
- [x] A cancelled or failed command leaves no process from its tree running

## Review notes (worker 51, 2026-12-08)
- Findings: T128 (high), T129 (high), T130 (medium), T131 (low-medium), T132 (low-medium). Tests: `approval-scope.test.ts`, `log-tail-bound.test.ts`, `claude-code-hook-bypass.test.ts` (expected-failure, each checked to fail for its reason with the mark off).
- "No command runs without an approval stored for its folder, program and script": not held, see T128/T129. "Every rule ... holds": not held (T130 input size, T132).
- Checked and held: door/MCP have no approve path (no-approval.test.ts + read); the run-time gate re-checks feature/folder/approval so Retry, Start now and requestId repeats cannot skip approval; folder check follows junctions/8.3/trailing dots via realpath, refuses UNC and `..`; another folder (also a subfolder) asks again; no shell (batch files refused, args quoted for CreateProcess); job object with kill-on-close, no breakaway flag, below-normal priority and hard CPU cap; the 24 h timeout is checked on approve and every 10 min; app logs carry ids and folders only, no token.
- Not tested live: processes started through WMI / Task Scheduler by an approved script leave the job (Windows limitation; the script is one the user approved). The command gets the app's whole environment.

## Not yet reviewed
- (Screens) The approval prompt, Queue row buttons and Settings > Outside access list opened in the real app at 1440x900 and at the smallest window, with their loading/empty/error states (the worktree has no renderer build in out/).
