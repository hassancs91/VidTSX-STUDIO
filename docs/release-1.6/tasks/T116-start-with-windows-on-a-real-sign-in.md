# T116: Check Start with Windows on a real sign-in (packaged build)

Milestone: M4 · Type: you · Depends on: T25

## Why
T25's code is built and checked in the dev app and by code tests, but two of
its boxes can only be proven on a packaged build and a real Windows sign-in:
registering the installed app with Windows, and a start by Windows staying in
the tray. On Hasan's laptop these were not run: signing out would disturb his
session, and the harness refuses to write a start-up entry there. A worker
cannot start the Vagon test machine.

## Steps (on the Vagon test machine, or on a PC where signing out is fine)
1. Build or install the release-1.6 app (a packaged build, not `npm run dev`).
   Use a Windows account where VidTSX Studio does not already start with Windows.
2. Open the app, go to Settings > Background. "Start minimized" is greyed out.
3. Turn on "Start with Windows". Open Task Manager > Startup apps: "VidTSX
   Studio" is listed and Enabled. (Or `reg query HKCU\Software\Microsoft\Windows\CurrentVersion\Run /v "VidTSX Studio"`:
   the value is the app's .exe in quotes followed by `--vidtsx-autostart`.)
4. Turn on "Start minimized". Sign out of Windows and sign back in.
5. Expect: no VidTSX window and no splash appear; the VidTSX icon is in the
   tray (by the clock; it may be in the ^ overflow). Left-click it: the window opens.
6. Quit the app from the tray. Start it yourself from the Start menu: the window shows.
7. In Settings > Background turn "Start with Windows" off. Task Manager >
   Startup apps no longer lists it (the reg query in step 3 says the value is not found).
8. Open the app's log (Settings > About > Open logs folder, newest file) and
   search for "did not confirm": tell the next worker if that line is there
   (it means Electron's read-back of the entry disagreed; the entry still works if steps 3-5 passed).
9. (T120, only on a test machine where uninstalling is fine) Turn "Start with Windows" on again, then
   update the app once (install a newer build over it) and run the reg query from step 3: the value is
   still there. Then uninstall the app (Settings > Apps) and run the reg query: the value is not found.
10. Write the result (each step pass/fail) in this file under "Result", and tick T25's first two boxes if steps 3-5 and 7 passed.

## Result
(not run yet)
