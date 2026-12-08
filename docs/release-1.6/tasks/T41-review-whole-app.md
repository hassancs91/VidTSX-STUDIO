# T41: Review the whole app against the plan

Milestone: M6 · Type: review · Depends on: T40

## What to review
Everything from steps 1 to 6 together, against the whole plan and every decision D2 to D10. Run each step's gate again in the packaged build. Then mix them: an in-app render, a flow render, an outside render and an own-command job in one queue with the limit at 1; pause, reorder, force one, close to tray, quit and relaunch. Run the 1.5.3 regression too: one MOSS-Image picture and one picture from another family. Read the plan line by line and mark anything built differently.

## Blocks to check
- [x] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree.
- [x] (Least privilege) Each key and database user can do only what the app needs. No admin or root key is used while the app runs.
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [ ] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [ ] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.
- [ ] Every gate in plan section 4 passes in the packaged build
- [x] A 1.5.3 profile with a waiting queue opens in 1.6.0 with its jobs intact
- [x] With the door off and the tray setting off, the app behaves as 1.5.3 did when the window closes

## Worker 55 (2026-12-08)
- Checked across milestones in the built app (unpackaged, own profiles): a 1.5.3-schema queue database (done, cut-off rendering, two waiting rows) opens with every row; the cut-off one returns with restarts 1, all four render and history keeps its row. A mixed queue at heavy limit 1 (in-app render, outside render, approved own command): pausing the command's row suspends its whole tree and Resume continues; Start now on the in-app render pauses the command; quit ends the command's tree, relaunch puts both back and runs them; the door comes back on. Door off and tray off: close-to-tray.spec 'setting off' quits as before (check run).
- Blocks: one door token holds every outside right (accepted by the plan, 1.6.0 has one token); no admin key at run time. New files stay near 300 lines (scheduler.ts 308). Logs: door lines carry caller, call, job id and result, never the token (code read; T35 searched the profile).
- Findings: T137 (MCP has no way to the rendered file, plan step 5), T138 (Retry on a refused command never asks again).
- Unproven here: packaged build (C: 17 GB, D: 11 GB free, under the 20 GB rule), so no plan-section-4 gate ran packaged; T93, T116, T121, T39 stay open (scan red; Start with Windows on a real sign-in; a model-driven MCP session; live hook install). 1.5.3 MOSS-Image regression not run (local-model runs belong on Vagon). Flow renders in the mixed queue were not added by hand (flow-render-queue.spec covers the limit).

## Not yet reviewed
- Screens box: Queue, Settings > Render queue / Background / Outside access and the approval prompt at 1440x900 and the smallest window, with their states (reviews T21/T35/T40 did these per milestone; not redone together).
- Plan section 4 gates in the packaged build (needs 20 GB free).
- 1.5.3 regression pictures (MOSS-Image + another family), on Vagon.
- The 'Rules every change follows' box across the whole release (accessibility scan, screen states).
