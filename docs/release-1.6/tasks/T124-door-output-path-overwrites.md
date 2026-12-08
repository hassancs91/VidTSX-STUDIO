# T124: A caller-named output path silently replaces an existing file

Milestone: M5 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20. An outside submit with `outputPath` (`output-path.ts`, `submit-render.ts`) is used as given; only a job with no path gets a free name (`uniqueOutputPath`). A caller can name a file that already exists in the outside folder, or (once step 6 adds them) any video in an allowed project folder, and the render writes over it, including another caller's finished render that has not been downloaded yet, or a job still waiting with the same path.

## What a fix must achieve
A submit never replaces an existing file or another job's output: either refuse it (409, naming `outputPath`) or step to a free name the way default names do, and say which in the reply. The rule is the same for HTTP and MCP.

## Done when
- [ ] A named output path that already exists, or belongs to a queued or running job, is refused or moved to a free name; the reply says which.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "does not write over a file already at the named output path" (`src/main/services/door/submit-reach.test.ts`) is removed, and the test passes.
