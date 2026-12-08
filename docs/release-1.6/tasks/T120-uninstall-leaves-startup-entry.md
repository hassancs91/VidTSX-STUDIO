# T120: Uninstalling leaves the Start with Windows entry behind

Milestone: M4 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07, by reading the build config. Start with Windows (T25) writes a value named "VidTSX Studio" under `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` through `app.setLoginItemSettings`. The NSIS section of `electron-builder.yml` has no `include` script, and electron-builder's default uninstaller does not remove login items, so a user who uninstalls with the setting on keeps a start-up entry pointing at a program that no longer exists (shown in Task Manager > Startup; Windows tries it at every sign-in). Not checked on a real uninstall (no installer run on this laptop; T116 covers the packaged sign-in).

## What a fix must achieve
The uninstaller removes the "VidTSX Studio" Run value (and is harmless when it is absent), for example with an `nsis.include` script whose `customUnInstall` macro runs `DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VidTSX Studio"`. An update (which runs the old uninstaller silently) must not lose the entry for a user who has the setting on: the app already re-registers at each start (`prepareStart`), or the macro skips the delete on an update (`${isUpdated}`). Check once on a packaged install/uninstall where that is allowed (T116's machine).

## Done when
- [x] Uninstalling removes the entry; an update keeps Start with Windows working.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "the NSIS uninstaller deletes the Run value the app registers" (`src/main/services/background/uninstall-entry-m4-review.test.ts`) is removed, and the test passes.

## Fix (worker 42, 2026-12-08)
- `resources/installer.nsh` (new) with `customUnInstall`: `${ifNot} ${isUpdated}` -> `DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VidTSX Studio"` (an update keeps it; the app also re-registers at start). `electron-builder.yml` nsis `include: resources/installer.nsh`.
- Checked: the macro compiles with electron-builder's makensis 3.0.4.1 (stub script with LogicLib); electron-builder's uninstaller.nsh inserts customUnInstall in the uninstall section where `${isUpdated}` is defined (its own templates use it there). A real install/update/uninstall is not allowed on this laptop: added as step 9 of you task T116.
- Tests: uninstall-entry-m4-review.test.ts mark removed, plus a test that the delete sits inside the not-updated branch.
- `npm run check` (worker 42, 2026-12-08, tree with T117-T120): types PASS, unit tests PASS (7714 passed, 0 expected fail), secret scan PASS, smoke PASS (34 app tests incl. quit-and-update with the new busy-step words), dependency scan FAIL only on T93's GHSA-343g-5v7x-x325 and GHSA-5qxq-cgm8-6j7r.
