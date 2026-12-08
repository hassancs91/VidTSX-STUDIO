# T124: A caller-named output path silently replaces an existing file

Milestone: M5 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20. An outside submit with `outputPath` (`output-path.ts`, `submit-render.ts`) is used as given; only a job with no path gets a free name (`uniqueOutputPath`). A caller can name a file that already exists in the outside folder, or (once step 6 adds them) any video in an allowed project folder, and the render writes over it, including another caller's finished render that has not been downloaded yet, or a job still waiting with the same path.

## What a fix must achieve
A submit never replaces an existing file or another job's output: either refuse it (409, naming `outputPath`) or step to a free name the way default names do, and say which in the reply. The rule is the same for HTTP and MCP.

## Done when
- [x] A named output path that already exists, or belongs to a queued or running job, is refused or moved to a free name; the reply says which.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "does not write over a file already at the named output path" (`src/main/services/door/submit-reach.test.ts`) is removed, and the test passes.

## Done (worker 47, 2026-12-08)
- Refused, not renamed: `door/output-claim.ts` holds a caller-named path from the check until its job is queued; a path with a file there (any lstat result but ENOENT), a waiting or rendering job writing it (`DoorQueue.outputsInUse`, case-insensitive on Windows) or a racing submit gets 409 on `outputPath` with a message saying so and how to get a free name. Same code for HTTP and MCP (`submitOutsideRender`). Tests in `submit-reach.test.ts` (existing file, queued job, race).
