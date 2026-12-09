# T141: After the page closes its own window, a second launch shows no window

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by worker 63 (review T41, packaged 1.9.6 build on the Vagon box, close to tray on, renders running). Calling `window.close()` from the main window's page destroyed the main BrowserWindow: no "Window closed to the tray" line, no quit question, the window was gone (`BrowserWindow.getAllWindows()` empty) while main kept running and finished the queue. A second launch of the app then showed nothing: the running copy did not make a new window, so the app could only be reached from the tray. Closing with the window's own X (BrowserWindow.close) behaves correctly (hides to the tray).

A user cannot call `window.close()` directly, but any page code (or a future feature) that does ends in a windowless app, and the second-launch path has no fallback for a destroyed window.

## What a fix must achieve
A second launch (and the tray's Open) always ends with a visible main window: if the window was destroyed, a new one is made. Optionally, a close started by the page goes through the same close-to-tray and quit-question decision as the X.

## Done when
- [ ] With the main window destroyed while the app runs, a second launch shows a new main window (app test on the built app: close via the page, launch a second copy on the same profile, a visible main window appears)
- [ ] The tray's Open does the same (unit test on the show-window path with a destroyed window)
