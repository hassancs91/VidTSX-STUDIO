# T120: Uninstalling leaves the Start with Windows entry behind

Milestone: M4 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07, by reading the build config. Start with Windows (T25) writes a value named "VidTSX Studio" under `HKCU\Software\Microsoft\Windows\CurrentVersion\Run` through `app.setLoginItemSettings`. The NSIS section of `electron-builder.yml` has no `include` script, and electron-builder's default uninstaller does not remove login items, so a user who uninstalls with the setting on keeps a start-up entry pointing at a program that no longer exists (shown in Task Manager > Startup; Windows tries it at every sign-in). Not checked on a real uninstall (no installer run on this laptop; T116 covers the packaged sign-in).

## What a fix must achieve
The uninstaller removes the "VidTSX Studio" Run value (and is harmless when it is absent), for example with an `nsis.include` script whose `customUnInstall` macro runs `DeleteRegValue HKCU "Software\Microsoft\Windows\CurrentVersion\Run" "VidTSX Studio"`. An update (which runs the old uninstaller silently) must not lose the entry for a user who has the setting on: the app already re-registers at each start (`prepareStart`), or the macro skips the delete on an update (`${isUpdated}`). Check once on a packaged install/uninstall where that is allowed (T116's machine).

## Done when
- [ ] Uninstalling removes the entry; an update keeps Start with Windows working.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "the NSIS uninstaller deletes the Run value the app registers" (`src/main/services/background/uninstall-entry-m4-review.test.ts`) is removed, and the test passes.
