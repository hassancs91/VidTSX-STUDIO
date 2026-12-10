# T39: Install the hook and approve the first command

Milestone: M6 · Type: you · Depends on: T37, T38

## What you need to do
1. In VidTSX Settings, under Outside access, turn the door on and turn on own-command jobs.
2. Add one LWH repo folder to the allowed folders.
3. Click the button that copies the Claude Code setup command, and run it in a terminal.
4. Follow `docs/render-box/` to install the hook file.
5. In a Claude Code session in that repo, ask for a render. Watch it reach the box and wait as "needs approval".
6. Approve it in the app, and watch it render beside an in-app render.
7. Ask for a second render with other arguments. Under the exact-command rule (T128/T129, accepted by Hasan 2026-12-09) it asks for approval again; the same command as step 6 runs without asking.
8. Reply `done`, or say what went wrong.

## What to give back
`done` and the repo you used, or the step that failed. Do not paste the token into the chat.
