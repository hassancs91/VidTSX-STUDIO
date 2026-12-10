# T24: Close to the tray

Milestone: M4 · Type: build · Depends on: T21

## What to build
With "Keep running in the tray when I close the window" turned on in Settings (off by default), closing the window hides the app in the tray and renders carry on. The tray menu opens the window, shows the queue state, pauses or resumes the queue, and quits. The first time, a notification says the app is still running. Starting the app again opens the window. Plan step 4, decision D4.

## Blocks
None

## Done when
- [x] With the setting off, closing the window quits the app as it does today
- [x] With the setting on, closing the window keeps the app in the tray and a running render finishes
- [x] The tray menu opens the window, shows how many jobs run and wait, pauses and resumes the queue, and quits
- [x] The first close to the tray shows one notification; later closes do not
- [x] Starting the app a second time opens the existing window and no second copy runs
- [x] If the tray icon cannot be created, closing the window quits the app and the reason is logged

## How to test
- Code tests: the close decision for each setting value, the tray menu's state text, the once-only notification.
- App test: in the dev app and in the packaged build, close the window during a render and reopen it from the tray.

## Needs from you
None

## Proof (worker 39)
- Code tests: `src/main/services/background/*.test.ts` (close decision per setting value, tray menu state text, once-only notice, tray controller incl. a tray that cannot be made), `src/main/ipc/background-handlers.test.ts`, `src/main/ipc/flush-guard.test.ts`.
- App test (built dev app): `e2e/close-to-tray.spec.ts` - setting off quits; a tray forced to fail quits and logs the reason; setting on (turned on by keyboard in Settings): close hides, the render finishes hidden, tray pause/resume/open/quit, one notice over two closes, a second launch shows the hidden window and exits itself; the Settings row's loading and error states (forced) and Try again.
- Packaged build (worker 39, dist/win-unpacked on a throwaway profile, deleted after): with the setting on, closing the window during a render hid it, the render finished hidden, and a second launch (exit 0) showed the window. The tray menu itself is not clickable by a test on a packaged build (its test hook is unpackaged-only).
