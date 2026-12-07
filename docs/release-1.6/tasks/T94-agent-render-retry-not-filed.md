# T94: An agent render retried from the Queue screen is never filed

Milestone: M2 · Type: fix · Depends on: none · Seriousness: medium (a regression from 1.5: the user retries a failed agent render, it renders, and the video never reaches the library or the chat)

## What is wrong
Found by review T12 (worker 26, 2026-12-07), code read and unit test.
1. `RenderJobFollower` (`src/main/services/agents/render-job-follow.ts`) stops following a job the moment its row is `error` or `cancelled`, and unsubscribes when nothing is left.
2. `reconcileSessionRenderJobs` skips artifacts that are already `failed` or `cancelled`.
3. So when the user presses Retry on that row in the Queue screen (same job id), the render runs and finishes, but nothing in main hears it: no library entry, no `video` artifact, and the job artifact stays "failed". Before 1.6 the window reported every row change and a retry was filed (the comment in `render-jobs.ts` above the cancelled/failed guard still says a queue retry works).

## What a fix must achieve
An agent job that failed or was cancelled and is then retried from the Queue screen goes back to running in its session and, when it finishes, is filed once in the library with the brand tag and the chat is told, the same as a first-time render. This must also hold when the retry happens while the session is closed (reconcile on open).

## Done when
- [ ] A retried agent render that finishes is filed once and the job artifact is `completed` with its `resultArtifactId`
- [ ] The same when the session was closed during the retry and opened afterwards
- [ ] The expected-failure mark on "is filed in the library and the job artifact completes" (`src/main/services/agents/agent-render-retry-review.test.ts`) is removed, and the test passes.
