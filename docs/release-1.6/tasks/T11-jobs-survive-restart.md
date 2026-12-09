# T11: Jobs survive a restart

Milestone: M2 · Type: build · Depends on: T08

## What to build
Waiting jobs start again when the app opens. A job that was rendering when the app died goes back to waiting and runs again. A job that has been put back twice is marked failed, so one bad job cannot crash the app on every launch. Finished rows stay until the user clears them, and the box never deletes an output file. Plan step 1.

## Blocks
None

## Done when
- [ ] Quit with two jobs waiting, relaunch: both run without a click
- [ ] Kill the app mid-render, relaunch: that job runs again from the start
- [ ] Kill the app twice on the same job: the third launch shows it failed with "the app closed twice during this render" and the next job starts
- [ ] Finished rows are still listed after a restart; Clear finished removes them and they stay removed
- [ ] Clearing a finished row does not delete its output file

## How to test
- Code tests: recovery of waiting and rendering rows, the restart counter and the two-restart rule.
- App test: the three kill-and-relaunch cases above, on an isolated profile.

## Needs from you
None
