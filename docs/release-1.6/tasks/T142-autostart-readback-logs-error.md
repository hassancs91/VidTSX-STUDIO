# T142: The start-with-Windows read-back logs an error on a working entry

Milestone: M4 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by worker 63 (packaged 1.9.5 on the Vagon box, Windows Server 2025, app run as the standard account `upgrader`). Turning on Start with Windows wrote the right value (`HKCU\...\Run` "VidTSX Studio" = the exe in quotes + `--vidtsx-autostart`, checked with a registry read), but the app logged at level error: "Windows did not confirm the start-with-Windows change on read-back; the change is kept". T116 step 8 asks exactly about this line. `electron-login-item.ts` `isOn` reads `app.getLoginItemSettings({ path, args })` and accepts openAtLogin, executableWillLaunchAtLogin or a launchItems entry with our name; on this machine none of them matched although the value is there.

The structured-logs rule wants errors for failures; a working entry logged as an error sends a reader after a problem that is not there.

## What a fix must achieve
The read-back recognises the app's own Run value when it exists (for example read the Run value itself, or match launchItems by path and args), and a disagreement that does not stop the entry is logged as a warning with what was read.

## Done when
- [x] Unit test: a Run value with our name, exe and `--vidtsx-autostart` counts as confirmed; a missing value does not; the log level for an unconfirmed change is warn
- [ ] Recorded in the packaged app (Vagon or a test PC): turning the setting on logs no error

## Result (worker 64)
- `src/main/services/background/run-value.ts` (pure): finds our value in `reg query HKCU\...\Run /v "VidTSX Studio"` output and checks its command is this exe (case and slashes ignored) with exactly `--vidtsx-autostart`. `electron-login-item.ts` `isOn` now confirms when Electron lists the entry OR that Run value matches, and returns what it read ("Electron does not list the entry; Run value \"...\""). `login-item.ts` passes that as `readBack` when unconfirmed (a throwing read-back gives "the read-back failed"); `apply-change.ts` logs the unconfirmed case at **warn** with `readBack`, no longer error.
- Tests: `run-value.test.ts` (working value confirmed, missing value not, other exe / missing or extra argument / broken quote not), `login-item.test.ts` (readBack carried, throwing read-back unconfirmed), `apply-change.test.ts` (warn with readBack, no error; nothing logged when confirmed). The parser was also run against this laptop's real `reg query` output (10 Run values incl. names with spaces all found; a missing name makes reg exit 1 -> null).
- Box 2 NOT done: needs the packaged app on a Windows box (Vagon is being stopped; no packaged build here). To record: packaged build, Settings > Background > Start with Windows on, the log shows "Registered to start with Windows" and no "did not confirm" line (at most a warn).

