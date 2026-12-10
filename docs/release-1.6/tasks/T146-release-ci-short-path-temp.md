# T146: Release CI fails its unit tests on the runner's short temp path

Milestone: M6 · Type: fix · Depends on: none · Seriousness: high (blocks the 1.6.0 release build)

## What is wrong
Release CI failure, filed by the orchestrator. The release run 48359394932 (GitHub Windows runner, tag v1.6.0) failed at "Unit tests":
- `src/main/services/own-command/submit-command.test.ts:90` "expected 1000 to be undefined"
- `src/main/services/own-command/submit-command.test.ts:107` expected `C:\Users\RUNNER~1\AppData\Local\Temp\...\out\e01.mp4`, received `C:\Users\runneradmin\...`
- `src/main/services/door/routes/commands.test.ts:86` folder expected in the `RUNNER~1` form, received the `runneradmin` form
- `src/main/services/background/uninstall-entry-m4-review.test.ts:19` ENOENT on `resources\installer.nsh` (the same log, not in the orchestrator's list)

The runner's `os.tmpdir()` is an 8.3 short path; the app canonicalizes folders to the long form (`fs.promises.realpath`). Hasan's laptop never hit this because its user folder name is already short.

## What a fix must achieve
- Reproduce with TEMP/TMP on an 8.3 short path and find every unit test that fails that way, not only the three named.
- Per failure: a test assumption is fixed in the test (compare real paths); a product difference between the short and long form of one folder (approvals, output path checks, the door's file gate, folder containment) is fixed in the product with a unit test that uses a short path.

## Done when
- [x] The cause of each failure is written in this file
- [x] Product differences fixed, with unit tests using a short path
- [x] The full unit suite passes with TEMP/TMP on a short path
- [x] `npm run check` fully passes

## Cause (worker 69)
Reproduced with TEMP/TMP = `D:\tmp-w69\AVERYV~1` (short name of `D:\tmp-w69\averyverylongfoldername`): the full suite failed exactly the three named tests (3 of 8203), nothing else.

1. `submit-command.test.ts:90` ("1000 vs undefined"): test assumption. The test built its "approved" command with `fs.realpathSync(proj)`, the JS realpath, which keeps an 8.3 name (`RUNNER~1`). The gate resolves the folder with `fs.promises.realpath`, the native one, which gives the long name, so the approval's folder did not match and the command was queued as "needs approval" (`approvalAskedAt: 1000`). In the product an approval is only ever made from the gate's own real folder (`approvals.ts` -> `checkCommand` -> `commandIdentity(folder.folder, ...)`), and a request in either spelling goes through the same realpath, so the product matched correctly. Fix: the tests use `realpathSync.native`.
2. `submit-command.test.ts:107` and `commands.test.ts:86`: the same test assumption (expected the JS realpath form; the product returns the real long form).
3. `uninstall-entry-m4-review.test.ts:19`: not the short path. The Windows runner checks files out with CRLF (`* text=auto` + autocrlf), so the regex `[^"\n]+` captured `resources/installer.nsh\r`. Test bug; the test now reads the yml with `\r\n` folded to `\n`. electron-builder itself reads CRLF YAML fine.

Product differences found while checking every containment check (not hit by CI, found by reading the code):
4. The door's render `outputPath` check (`door/output-path.ts`) was purely lexical: a short-spelled path inside the outside folder or an allowed folder was refused when the folder was stored long (and the other way round), the job's output was kept in whatever spelling was given, so the "file already claimed" check (T124) could miss two spellings of one file, and a junction inside an allowed folder could lead out of it. Fixed: both sides are compared in their real form (`src/main/utils/real-path-deep.ts`, the existing helper from the agents' file guard, now shared) and the real path is given back.
5. Own-command `outputPath` (`submit-command.ts` `outputIn`): an absolute short-spelled output path inside the (real, long) command folder was refused with 400. Fixed the same way: the output path is resolved to its real form before the inside check.
Already consistent (no change): the command folder gate (`folder-match.ts`, realpath of both the given and each listed folder), approvals (always made from the gate's real folder), the run-end output report (`output-report.ts`, realpath of both), the agents' file guard (real form of both).

## Fix (worker 69)
- `src/main/utils/real-path-deep.ts` (moved out of `agents/file-tool-guard.ts`, which now imports it).
- `door/output-path.ts` `checkOutputPath` is async, compares real forms, returns the real path; `door/submit-render.ts` awaits it.
- `own-command/submit-command.ts` `outputIn` is async and resolves the real form.
- Tests: `utils/short-path-for-tests.ts` (`shortPathOf`, via `cmd for %~sI`; null off Windows or with 8.3 names off, so the short-path tests skip there); `door/output-path.test.ts` (short spelling of the outside folder accepted both ways, short spelling of another folder refused, a junction out refused); `submit-command.test.ts` (short-listed folder + long request, long-listed + short request, approval holds, short output path inside; short spelling of an unlisted folder still 403); `commands.test.ts`, `submit-command.test.ts`, `routes/renders.test.ts` use `realpathSync.native`; uninstall test CRLF-safe.

## Verification (worker 69)
- Before the fix, full unit suite with TEMP/TMP = `D:\tmp-w69\AVERYV~1`: 3 failed / 8203 (the three named; D:\tmp-w69\short1.log).
- After: full unit suite on the short path: 880 files / 8168 tests passed, 39 skipped (same skips as before: the new short-path tests ran) (D:\tmp-w69\short3.log).
- `npm run check` (TEMP/TMP `D:\tmp-w69`): ALL PASS - types baseline 24/8, unit, dependency scan, secret scan, smoke 60/60 (D:\tmp-w69\check2.log).
- The CRLF failure is confirmed by running the test's regex on the yml with CRLF endings (captures `resources/installer.nsh\r`); not reproducible in this LF worktree, so it is proven on the next CI run.
