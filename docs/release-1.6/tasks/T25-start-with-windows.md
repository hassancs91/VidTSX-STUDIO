# T25: Start with Windows

Milestone: M4 · Type: build · Depends on: T24, T116

## What to build
Two settings, both off by default: "Start with Windows", and "Start minimized", which applies only to that start with Windows. With both on, the PC boots and VidTSX sits in the tray, ready to render. Plan step 4.

## Blocks
None

## Done when
- [ ] Turning "Start with Windows" on registers the installed app to start at sign-in; turning it off removes it
- [ ] With "Start minimized" on, a start by Windows shows no window and the tray icon is there
- [x] A start by the user's own click always shows the window
- [x] "Start minimized" is greyed out while "Start with Windows" is off
- [x] In the dev app the settings are shown but register nothing, and say so

## How to test
- Code tests: the login-item call for each setting value, and how a start by Windows is told from a start by the user.
- App test: in the packaged build, turn both on, sign out and in, and find the app in the tray.

## Needs from you
None

## Proof so far (worker 39)
- Code tests: `src/main/services/background/start-rules.test.ts` (start by Windows vs by the user, hidden only with both settings on, the login-item call per setting value, dev copy registers nothing), `login-item.test.ts`, `apply-change.test.ts` (registers before saving; a refusal saves nothing), `background-rules.test.ts` (Start minimized greyed out = refused while Start with Windows is off).
- App test (built dev app): `e2e/start-with-windows.spec.ts` - by keyboard; Start minimized disabled until Start with Windows is on; the dev note shows; nothing written under HKCU Run; a start with Windows' argument stays hidden with the tray there and no splash, Open from the tray shows it; a user start shows the window; with Start minimized off a start by Windows shows it.
- Packaged build (dist/win-unpacked on a throwaway profile, deleted after): close to the tray during a render, the render finished hidden, a second launch showed the window. Registering with Windows from the packaged copy was NOT completed: the first try's read-back (`openAtLogin`) said no entry (it only reads a value named after the AppUserModelId, so the check now also looks at `launchItems` / `executableWillLaunchAtLogin` and an unconfirmed read-back is logged, not refused), and the harness then refused further start-up-entry writes on this laptop. No VidTSX entry is left under HKCU Run or StartupApproved (checked).
- Waits on T116 for boxes 1 and 2 (registration + a real sign-in).
