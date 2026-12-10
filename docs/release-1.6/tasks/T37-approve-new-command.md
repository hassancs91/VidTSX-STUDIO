# T37: Approve a new command once

Milestone: M6 · Type: build · Depends on: T36

## What to build
The first time a command is new for its folder, the job waits as "needs approval" and the app asks the user, with a tray notification if the window is closed. After a yes, that command runs without asking. "The same command" means the same program and script file in the same folder; the arguments after it may change. A command that carries code inline, such as `node -e` or `powershell -c`, must match exactly. Settings lists the approved commands and can remove them. Plan step 6, decision D9.

## Blocks
None

## Done when
- [x] A new command waits as "needs approval"; it does not run and takes no slot
- [x] Yes runs it and stores the approval; No fails the job with "not approved" and stores nothing
- [x] The same program and script with other arguments runs without asking
- [x] The same script in another folder asks again
- [x] A command with inline code asks again unless it matches an approved one exactly
- [x] With the window closed, a tray notification opens the approval when clicked
- [x] Settings lists approved commands by folder; removing one makes the next submit ask again
- [x] The approval can only be given in the app: no door call and no MCP tool can approve
- [x] A job that waits for approval longer than 24 hours fails with "approval timed out"

## How to test
- Code tests: the matching rule (program, script, folder, inline-code forms for node, python, powershell, cmd, bash), the stored list, the timeout.
- App test: submit a new command, approve it, submit it again with other arguments, then remove the approval and submit again.

## Needs from you
None
