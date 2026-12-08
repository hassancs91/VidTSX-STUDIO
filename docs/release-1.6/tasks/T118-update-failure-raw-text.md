# T118: An unknown update failure shows its raw error text

Milestone: M4 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T27 (worker 41, 2026-12-08) on 75ba1e07. `updater/update-error-text.ts` `toUserMessage` (moved out of updater-service.ts by T26 and used by the new `update-install.ts` `runInstall`) maps a few known errors to sentences and returns the raw `error.message` for anything else. A failure of `quitAndInstall` (for example `spawn C:\Users\…\VidTSX-Studio-Setup-9.9.9.exe ENOENT`) is returned to the renderer as `error` and shown in the update confirm's toast; check and download failures reach Settings > Updates the same way. The (Error handling) rule: no raw error reaches the screen.

## What a fix must achieve
Every update failure the user sees is a plain sentence (an unknown one gets a general sentence such as "The update couldn't be installed. Try again from Settings → Updates."); the raw error is logged with detail. Known errors keep their current sentences.

## Done when
- [x] An unknown failure shows a plain sentence with no path or error code; the log keeps the detail.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure marks on "an unknown failure never shows its raw text" and "a failed \"Restart & install\" answers the screen in plain words" (`src/main/services/updater/update-error-m4-review.test.ts`) are removed, and the tests pass.

## Fix (worker 42, 2026-12-08)
- `update-error-text.ts`: unknown failures return `UNKNOWN_UPDATE_FAILURE` ("The update couldn't be completed. Try again from Settings → Updates."); known sentences kept. The raw error stays in the log (error event, runInstall's log.error, and a new warning in downloadUpdate's catch).
- Tests: update-error-text.test.ts (known + unknown), update-error-m4-review.test.ts marks removed.
- `npm run check` (worker 42, 2026-12-08, tree with T117-T120): types PASS, unit tests PASS (7714 passed, 0 expected fail), secret scan PASS, smoke PASS (34 app tests incl. quit-and-update with the new busy-step words), dependency scan FAIL only on T93's GHSA-343g-5v7x-x325 and GHSA-5qxq-cgm8-6j7r.
