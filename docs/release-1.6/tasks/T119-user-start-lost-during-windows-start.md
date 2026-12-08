# T119: Starting the app while Windows is starting it minimized does not open the window

Milestone: M4 · Type: fix · Depends on: none · Seriousness: medium-low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07. With Start with Windows and Start minimized on, a start by Windows (`--vidtsx-autostart`) shows no splash and keeps the window hidden (`prepareStart` sets `hiddenStart`). If the user starts the app themselves while that start is still loading (before `startApp` has made the main window, which at sign-in can be several seconds), `app-main.ts` `handleSecondInstance` does `if (mainWindow) showMainWindow()`: there is no window yet, so nothing happens, and when the window is made it stays hidden (`showWindowAtStart()` is false). The user's click is lost; T25's rule "a start by the user's own click always shows the window" does not hold. A package double-clicked in that moment is parked but not shown either.
Seen live in the built dev app (own profile, settings both on): launched with `--vidtsx-autostart`, a plain second launch at once exited 0, and the window was still hidden 30 s later. With the second launch 0.8 s later (window already made) the window showed.

## What a fix must achieve
A second launch at any moment of a hidden start makes the window show once it exists, and never makes a second window. Starts by Windows with nobody clicking still stay in the tray.

## Done when
- [ ] A user start that arrives before the window exists makes it show when ready; no second window is created.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "a second launch before the main window exists still makes the window show" (`src/main/app-main-m4-review.test.ts`) is removed, and the test passes.
