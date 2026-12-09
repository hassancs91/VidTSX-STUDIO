# T25: Start with Windows

Milestone: M4 · Type: build · Depends on: T24

## What to build
Two settings, both off by default: "Start with Windows", and "Start minimized", which applies only to that start with Windows. With both on, the PC boots and VidTSX sits in the tray, ready to render. Plan step 4.

## Blocks
None

## Done when
- [ ] Turning "Start with Windows" on registers the installed app to start at sign-in; turning it off removes it
- [ ] With "Start minimized" on, a start by Windows shows no window and the tray icon is there
- [ ] A start by the user's own click always shows the window
- [ ] "Start minimized" is greyed out while "Start with Windows" is off
- [ ] In the dev app the settings are shown but register nothing, and say so

## How to test
- Code tests: the login-item call for each setting value, and how a start by Windows is told from a start by the user.
- App test: in the packaged build, turn both on, sign out and in, and find the app in the tray.

## Needs from you
None
