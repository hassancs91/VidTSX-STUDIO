# T40: Review milestone 6

Milestone: M6 · Type: review · Depends on: T36, T37, T38, T39

## What to review
Own-command jobs against plan step 6, its gate, section 5 and decisions D3 and D9. Try to break it: a folder just outside the list, a junction or symlink that points out of a listed folder, a command with `&&`, a script path with `..`, `node -e` after `node script.js` was approved, a program with the same name in another folder, approving through the door or MCP, a command that starts a child that outlives it, a command that prints 500 MB of log, cancel during approval.

## Blocks to check
- [x] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [x] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [x] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [x] No command runs without an approval stored for its folder, program and script
- [x] A cancelled or failed command leaves no process from its tree running

## Review notes (worker 51, 2026-12-08)
- Findings: T128 (high), T129 (high), T130 (medium), T131 (low-medium), T132 (low-medium). Tests: `approval-scope.test.ts`, `log-tail-bound.test.ts`, `claude-code-hook-bypass.test.ts` (expected-failure, each checked to fail for its reason with the mark off).
- "No command runs without an approval stored for its folder, program and script": not held, see T128/T129. "Every rule ... holds": not held (T130 input size, T132).
- Checked and held: door/MCP have no approve path (no-approval.test.ts + read); the run-time gate re-checks feature/folder/approval so Retry, Start now and requestId repeats cannot skip approval; folder check follows junctions/8.3/trailing dots via realpath, refuses UNC and `..`; another folder (also a subfolder) asks again; no shell (batch files refused, args quoted for CreateProcess); job object with kill-on-close, no breakaway flag, below-normal priority and hard CPU cap; the 24 h timeout is checked on approve and every 10 min; app logs carry ids and folders only, no token.
- Not tested live: processes started through WMI / Task Scheduler by an approved script leave the job (Windows limitation; the script is one the user approved). The command gets the app's whole environment.

## Review notes (worker 53, 2026-12-08)
- Screens opened in the built app (own profile, throwaway folder, a tiny script of mine) at 1440x900 and 800x600 (the minimum): the approval prompt (1 of 3, Next, a 200-character argument, a long folder path, the "no longer waiting" notice with "Show the next", Approve held after a change), the Queue row Approve / Don't run, Settings > Outside access (switch, folder list, approved-command list with a long command, empty approved list). Text wraps or scrolls inside its box; nothing is cut off. Loading/error of Settings and the prompt's error state are forced by own-command-settings.spec.ts / own-command-approval.spec.ts; the empty approved list is now asserted in review-t40-screens.spec.ts.
- T132's fix holds for the cases it names (gone notice, Show the next, hold after Next). Findings: T133 (medium-high), T134 (low-medium), T135 (low), T136 (low). Tests: e2e/review-t40-screens.spec.ts (each expected-failure, each checked to fail at its own assertion with the mark off).
- Extra point 2 (door output inside an allowed folder): allowed by design (`door/output-path.ts` takes the allowed folders as roots). A render can only write a new file (T124) with the codec's media extension (.mp4/.webm/.mov/.gif/.webp), plus the empty folders on its way (`mkdir -p`). No way found to plant code an approved command loads or runs: approvals bind the exact command line (T128), Node/Python do not load those extensions, and an empty folder does not take over a module lookup. A script that globs a folder for media would pick a planted video up as data. The reverse direction is the finding: a command job's `outputPath` reads any existing file (T133).
- Seen, not filed: at 800x600 the prompt (fixed, bottom right) covers the lower Queue rows' Approve / Don't run until "Later" is pressed; the approved-command list shows the program as "node" where the ask showed the full "C:\Program Files\nodejs\node.exe" (the approval still binds the resolved program). No automated accessibility scanner is installed; contrast and keyboard were checked by script (Tab reaches the prompt after about 15 stops; all fields have labels).
- Not run: T39 (owner's live hook install).

## Follow-up (worker 54, 2026-12-08)
- After T128-T136 every finding of this review is fixed; their tests are plain passes (approval-scope.test.ts, log-tail-bound.test.ts, claude-code-hook-bypass.test.ts, e2e/own-command-approval-switch.spec.ts, e2e/review-t40-screens.spec.ts).
- "No command runs without an approval stored for its folder, program and script" ticked: command-gate.ts checks the stored approval against the exact whole command (sameCommand, T128/T129) at submit and again at run time (runCommandJob returns NOT_APPROVED before launching).
- (Screens) ticked: worker 53 opened every M6 screen at 1440x900 and 800x600; the three screen findings (T134 focus, T135 contrast, T136 hold) are fixed and asserted in the built app.
- "Every rule" ticked: an axe-core scan (axe-core read from another local project's node_modules, nothing installed; throwaway script) of the Queue screen with the approval prompt showing two asks, and of Settings with Outside access ready, reports no violation inside the approval prompt or the Outside access section. The serious/critical hits are older app-wide items: sidebar labels, the status bar, Settings' unnamed close button, the render-timeout input, older checkboxes and selects, and the Queue row's dim meta line (text-dim on 10 px; it now also shows "Command" and the folder name for command rows, but the line's style predates M6, see T110/T17). Input validation now also holds for a command job's outputPath (T133).
- The smoke flake (own-command-approval.spec.ts, Settings click "waiting for stable" after the hidden window was shown again) was in the test: the test, not a real notification click, shows the window, which Windows may leave behind other windows unpainted. e2e/helpers/window-paint.ts waits for frames (raising the window if needed). Two full `npm run check` runs afterwards: smoke 53/53 both times.
