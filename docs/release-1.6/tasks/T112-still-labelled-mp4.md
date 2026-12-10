# T112: A still is labelled "MP4" on its Queue row

Milestone: M3 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T21 (worker 34, 2026-12-08), in the built app. A still (T15, `kind: 'still'`) renders one frame to a PNG, but its Queue row reads "TSX Creator / Light / MP4 / 360p": the format label comes from the codec the submit carries (`getFormatLabel(job.codec)`), and the submit must name a video codec even for a still. The row says the job makes a video file it does not make. Seen while checking the rows: a still submitted with an explicit `.mp4` output path keeps that name, so the PNG is written to a file ending in `.mp4` (only the default path is switched to `.png` in `build-job.ts`).

## What a fix must achieve
A still's row shows PNG as its format. A still's output file always ends in `.png` (main changes or refuses a different extension, with a plain message).

## Done when
- [x] A still's row reads "... / Light / PNG / ..."; a still submitted with a `.mp4` path is refused or saved as `.png`, with a unit test for each case.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "T112: a still on the Queue screen is labelled as a PNG, not MP4" (`e2e/review-t21-screens.spec.ts`) is removed, and the test passes.
