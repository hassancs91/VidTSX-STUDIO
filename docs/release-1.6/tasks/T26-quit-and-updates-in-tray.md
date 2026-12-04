# T26: Quit and updates while rendering

Milestone: M4 · Type: build · Depends on: T24

## What to build
Quitting with jobs running asks first. If Windows shuts down, the running job returns to the queue on the next launch. Because a tray app rarely quits, the update confirm is also reachable from the tray, and an update never installs while a job is running unless the user says "install now". Plan step 4.

## Blocks
None

## Done when
- [ ] Quit from the tray or the window with a job running asks; "keep rendering" cancels the quit
- [ ] Quit with no job running quits at once
- [ ] A ready update shows in the tray menu and opens the same confirm the app uses today
- [ ] With a job running, the update waits; "install now" installs after a second confirmation that the job will restart
- [ ] After an update installed over a waiting queue, the waiting jobs run on the next launch

## How to test
- Code tests: the quit decision, the update gate with and without running jobs.
- App test: in the packaged build, quit during a render (both answers); a ready update during a render waits.
- Do not use `app.exit()`: the normal quit sequence is what lets the updater install on quit.

## Needs from you
None
