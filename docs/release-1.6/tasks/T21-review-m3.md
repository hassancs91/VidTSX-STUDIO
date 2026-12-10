# T21: Review milestone 3

Milestone: M3 · Type: review · Depends on: T14, T15, T16, T17, T18, T19, T20

## What to review
Queue options against plan step 2 and its gate: three queued jobs with the limit at 1 run in priority order; pause holds the second; Start now runs a fourth beside the first; a still runs beside a heavy render; a job under the disk floor waits and shows why. Try to break it: change every setting while jobs run, force five heavy jobs at once, reorder during a start, pause and resume quickly many times, type bad values into every new setting. If T20 was skipped, confirm the screen says only the queue can be paused.

## Blocks to check
- [x] (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- [x] (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- [x] (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.
- [x] (Data modeling) Each kind of thing is stored once, related things are linked, and no fact is kept in two places that can disagree.
- [x] Every rule in CLAUDE.md's "Rules every change follows" holds for this milestone's work
- [x] (Screens) Each screen this milestone built was opened in the real app at 1440×900 and at the smallest window the app allows. Nothing overflows, overlaps or is cut off, the text is readable, it is clear what to do next, and its empty, loading and error states show.

## Review (worker 33, 2026-12-08)
Code read of every M3 commit (e6fc5152..fd20469b) in main, IPC, preload and the Queue / Settings screens, plus unit tests and one measurement of the Windows suspend call. Findings, as expected-failure tests in `src/main/services/render-queue/pause-m3-review.test.ts` and `scheduler-m3-review.test.ts`:
- T105 (high): a pause whose PowerShell call fails because its last pid has ended leaves the render's processes suspended while the row says it keeps running.
- T106 (medium, also the Data modeling block: the paused state lives in two places, RunningPauses and the job pauser, that can disagree): Pause, Resume, Pause quickly with a failed first suspend leaves the render suspended while the queue thinks it runs.
- T107 (medium): ended job processes are never forgotten, so a pause can suspend a program that reused the id.
- T108 (medium): two renders together get more cores than "Cores to leave free" allows (T14's done box is ticked but its test asserts 6 + 3).
- T109 (low): Start now uses the last look's disk holds, so a just-filled drive can be forced under the floor.
Checked and holding: limit validation (0, negative, text, fractions refused in main), page size capped at 100, ids checked, Start now / pause IPC only (no door yet), queue pause saved and read back, light/heavy lanes, priority order and the reorder transaction, quit resumes paused renders before cancelling (bounded by the 3 s quit wait), unzipper 0.12.5 deduped.
Blocks: Modularity, Separation and Structured logs hold for M3's new files (scheduler.ts 298 lines; old large files untouched in shape).

## Review (worker 34, 2026-12-08)
In the built app (own throwaway profile, Playwright as in e2e/): Settings > Render queue and the Queue screen at 1440x900 content and at the smallest window (800x600, content 788x566); keyboard Tab order and Enter on every new control; an axe-core scan (axe-core read from another local project's node_modules, nothing installed) of the Settings row and the Queue screen empty, with waiting rows and with five running; live tries: five heavy renders forced with Start now (each Start now pauses the others, as PLAN step 2 says; all five finished), limits raised and lowered while three ran, cores 0 and 64 (refused), disk floor 100000 GB while running (waiting rows say "drive D: is nearly full", running ones carry on), Pause queue clicked ten times quickly (ends in the right state), Pause/Resume on a running render twelve times quickly (no notice, the render finished), Start now raced with move/priority calls (all accepted, no error), bad values ("", " ", abc, 1.5, -3, 999999, 1e3, 0x10) in all four fields (each refused in plain words, old value kept). Findings, as expected-failure tests in `e2e/review-t21-screens.spec.ts`:
- T110 (medium, Screens block): at 800x600 Queue rows squeeze the file name to ~30-60 px and the label line runs under the priority box and engine badge.
- T111 (low-medium, keyboard rule): Enter in a render-queue setting drops focus to the page body; the refusal is not tied to its field.
- T112 (low): a still's row says MP4; a still given a .mp4 path is written under that name.
- T113 (high, the check gate): `npm run check`'s unit step fails on 8ae217d0 because T107's expected-failure test passes on vitest's retry (`--retry=2`; the spawn hook installs once per process).
Holding: axe reports no violation inside the Settings > Render queue row or on the new Queue controls (all buttons, the priority select and the inputs have names; focus rings show); the serious/critical axe hits are older app-wide items (sidebar text contrast, the Settings dialog's unnamed close button and unlabelled render-timeout input), not M3's. Queue empty state shows at both sizes; error state is forced by e2e/review-t12-queue-screen.spec.ts.

## Review (worker 36, 2026-12-08)
In the built app on 714b4101 (own throwaway profile and Studio root, Playwright as in e2e/), the two areas left: the waiting-render notice with Start now (WaitingRenderNotice) on the TSX Creator and Studio screens at 1440x900 and 800x600, and the loading and error states of the Queue screen and Settings > Render queue, forced by swapping the main-process handlers (slow, thrown, refused). Tests in `e2e/review-t21-notice-states.spec.ts`. Findings, as expected-failure tests there:
- T114 (low-medium, Screens block): at 800x600 the TSX Creator's notice and Start now sit outside the ~190 px preview toolbar (Start now ends at x=872 in a 788 px window).
- T115 (low, Screen states rule): with rows shown, a failed re-read keeps the old rows (cancelled renders still say rendering / waiting, with Start now and Pause offered) and shows no error.
Holding (plain tests): both notices show the reason and Start now at 1440x900, Studio's also at 800x600; the Queue screen's loading ("Loading the render queue...") and error state with Try again; the Settings row's loading, its error for a refused and for a thrown read (plain message, no thrown text), and Try again recovering it.
Blocks: Data modeling holds after T106's fix (one paused mark wins). The "every rule" and Screens boxes stay open until T114 and T115 land (T110-T112 are fixed).

## Boxes closed (worker 37, 2026-12-08)
T114 (ba72cd7b) and T115 (a986824e) landed; with T105-T113 already fixed, every finding of this review is fixed. Their tests in `e2e/review-t21-notice-states.spec.ts` are plain passes (T114: Start now inside the preview tab bar at 800x600, checked by screenshot and a click there; 1440x900 keeps the one 36 px row. T115: the stale-list message shows, Try again clears it and the rows read "cancelled"). So the Screens box holds (every M3 screen at both sizes, with its empty, loading and error states) and the "every rule" box holds for M3's work (the serious axe hits worker 34 found are older app-wide items, not M3's). `npm run check`: every step passes except the dependency scan's known T93 tar ids.
