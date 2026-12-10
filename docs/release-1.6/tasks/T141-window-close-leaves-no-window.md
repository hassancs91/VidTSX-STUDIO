# T141: After the page closes its own window, a second launch shows no window

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by worker 63 (review T41, packaged 1.9.6 build on the Vagon box, close to tray on, renders running). Calling `window.close()` from the main window's page destroyed the main BrowserWindow: no "Window closed to the tray" line, no quit question, the window was gone (`BrowserWindow.getAllWindows()` empty) while main kept running and finished the queue. A second launch of the app then showed nothing: the running copy did not make a new window, so the app could only be reached from the tray. Closing with the window's own X (BrowserWindow.close) behaves correctly (hides to the tray).

A user cannot call `window.close()` directly, but any page code (or a future feature) that does ends in a windowless app, and the second-launch path has no fallback for a destroyed window.

## What a fix must achieve
A second launch (and the tray's Open) always ends with a visible main window: if the window was destroyed, a new one is made. Optionally, a close started by the page goes through the same close-to-tray and quit-question decision as the X.

## Done when
- [x] With the main window destroyed while the app runs, a second launch shows a new main window (app test on the built app: close via the page, launch a second copy on the same profile, a visible main window appears)
- [x] The tray's Open does the same (unit test on the show-window path with a destroyed window)

## Result (worker 64)
- Cause: `handleSecondInstance` in app-main only showed the window while `mainWindow` was set; once the window was destroyed (`closed` clears it) and startApp had already made it, a second launch did nothing. The tray's Open already re-made a destroyed window via `showMainWindow`.
- Fix: `showWindowForUserStart(windowMade)` in `src/main/services/background/index.ts` (made once -> `showMainWindow`, which shows the live window or makes a new one; before that -> the T119 show-when-ready path). `showMainWindow` logs and returns if a new window cannot be made, instead of throwing into the tray or second-launch handler.
- Tests: `src/main/services/background/show-window.test.ts` (tray Open with a destroyed window, second launch after the window is gone, live window reused, T119 path unchanged, window creation failing is logged) and the app test `e2e/close-to-tray.spec.ts` "T141: ..." (built app, close to tray on, a long render running, the page calls `window.close()` -> no main window, app alive; a second copy on the same profile -> a visible main window; destroyed again -> the tray's Open makes one). Passed in `npm run check` (13.4 s).
- Not done (optional part): a close started by the page still skips the close-to-tray / quit-question decision. Also not changed: the system monitor and updater keep the first window they were given, so after a re-made window the resource meter stops and update pushes go to the old window (low; noted in the handoff).

