# T96: Two renders of one composition in the same second write the same file

Milestone: M2 · Type: fix · Depends on: none · Seriousness: medium (a finished render is silently overwritten by the next one while both rows say "done"; "the box never deletes an output file" does not hold)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read and unit test.
1. `defaultRenderOutputPath` (`src/shared/render-output-path.ts`), used by `buildJob` and by retry (`freshOutputPath`), names the file `<composition>_<UTC time to the second>.<ext>`. Two jobs of the same composition added within one second (two quick Render clicks, ten jobs added fast, two Retry clicks) get the same path; the second render overwrites the first one's file.
2. Nothing checks whether the default path is already taken by a queued job or by a file on disk.
3. The composition id goes into the file name unchecked (only its length is validated), so an id with `..` or slashes puts the output outside the videos folder.

## What a fix must achieve
A job's default output path is never the path of another job in the queue or of an existing file, and always stays inside the output folder whatever the composition id holds. A caller-named output path is unchanged.

## Done when
- [x] A test: a default path that names an existing file gets a different name
- [x] The expected-failure marks on "two jobs of one composition added 400 ms apart never share an output file" and "a composition id with path parts never puts the output outside the videos folder" (`src/main/services/render-queue/output-path-collision-review.test.ts`) are removed, and the tests pass.
