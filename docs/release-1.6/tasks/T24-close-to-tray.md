# T24: Close to the tray

Milestone: M4 · Type: build · Depends on: T21

## What to build
With "Keep running in the tray when I close the window" turned on in Settings (off by default), closing the window hides the app in the tray and renders carry on. The tray menu opens the window, shows the queue state, pauses or resumes the queue, and quits. The first time, a notification says the app is still running. Starting the app again opens the window. Plan step 4, decision D4.

## Blocks
None

## Done when
- [ ] With the setting off, closing the window quits the app as it does today
- [ ] With the setting on, closing the window keeps the app in the tray and a running render finishes
- [ ] The tray menu opens the window, shows how many jobs run and wait, pauses and resumes the queue, and quits
- [ ] The first close to the tray shows one notification; later closes do not
- [ ] Starting the app a second time opens the existing window and no second copy runs
- [ ] If the tray icon cannot be created, closing the window quits the app and the reason is logged

## How to test
- Code tests: the close decision for each setting value, the tray menu's state text, the once-only notification.
- App test: in the dev app and in the packaged build, close the window during a render and reopen it from the tray.

## Needs from you
None
