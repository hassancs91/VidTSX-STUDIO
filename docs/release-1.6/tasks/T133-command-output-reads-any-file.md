# T133: A door caller can read any file in an allowed folder through an approved command's "outputPath"

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium-high

## What is wrong
Found by worker 53 (review T40), run in the built app. `outputPath` on `POST /v1/commands` is not part of what an approval binds (T128: program, folder, whole argument list), and after the run `declaredOutput()` (`src/main/services/own-command/output-report.ts`) accepts any non-empty file inside the folder, whether or not the command wrote it. So a door caller re-sends an already-approved command (no new ask) with `"outputPath": "secret.txt"` (or `.env`, a key file, anything in the project), the job ends "done" with that file as its output, and `GET /v1/renders/:id/file` streams it. The door was closed to file reads elsewhere (T122, T127); this reopens it for every allowed folder.

## What a fix must achieve
A command job's reported output, and so the door download, is only a file the command itself wrote during this run (for example: refuse an `outputPath` that already exists at submit, as T124 does for renders, and check the file was written after the job started), or the declared output is shown in the approval and bound by it. A file that was already there is never handed to the caller.

## Done when
- [ ] An approved command re-sent with an existing file as `outputPath` does not return that file through the door (refused at submit, or the job fails with a plain message)
- [ ] A command that really writes its declared output still reports and downloads it
- [ ] The expected-failure mark on "T133: an approved command re-sent with another file as "outputPath" does not hand that file to the door caller" (e2e/review-t40-screens.spec.ts) is removed, and the test passes.
