# T105: A failed pause can leave a render's processes suspended

Milestone: M3 · Type: fix · Depends on: none · Seriousness: high

## What is wrong
Found by review T21 (worker 33, 2026-12-08), code read and measurement on the dev laptop.
1. `process-suspend.ts` suspends and resumes on Windows with one PowerShell loop over the pids. When the LAST pid in the list has ended since the listing (a short-lived ffprobe, conhost or browser helper), the caught `Get-Process` error leaves `$?` false and PowerShell exits with code 1. `execFile` rejects, so the call fails although every live pid WAS suspended (measured: `[live, gone]` exits 1, `[gone, live]` exits 0). Resume has the same flaw.
2. `job-pauser.ts` then undoes the pause by resuming only the pids it had recorded; the pids of the failed call were never recorded. The render's processes stay suspended, the row says "Could not pause this render. It keeps running.", the stall guard is released, and a quit does not resume them (the scheduler does not think the job is paused). The render hangs until cancelled, and suspended processes can outlive the app.

## What a fix must achieve
A pid that has ended never makes the whole suspend or resume fail, and the call reports exactly the pids it reached. A pause that does fail leaves no process suspended: everything the failed call reached is resumed. The `JobPauser.pause` contract ("throws when that failed; nothing stays suspended") holds.

## Done when
- [x] Suspending a tree whose last listed process has ended reports the live pids it suspended (Windows test with a real process).
- [x] A pause whose suspend fails part-way leaves no process suspended.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure marks on "suspending a tree whose last listed process has just ended still reports the live ones it suspended" and "a pause whose suspend call fails part-way leaves no process suspended" (`src/main/services/render-queue/pause-m3-review.test.ts`) are removed, and the tests pass.
