# T109: Start now can force a render under the disk floor when the drive filled since the last look

Milestone: M3 · Type: fix · Depends on: none · Seriousness: low

## What is wrong
Found by review T21 (worker 33, 2026-12-08), code read and unit test. `startNow` refuses a job held by the free-space floor using the holds the last `pump` worked out. The queue only looks again on an event (submit, a job ending, a settings change) or every 10 s while something is already held. A drive that dropped under the floor since that look (the running render's own output, another program) lets Start now start the job under the floor, which T19's note says it must not.

## What a fix must achieve
Start now reads the job's drive afresh before forcing it, and refuses with the usual plain message when the drive is under the floor. An unreadable drive keeps today's rule (start, and log).

## Done when
- [ ] Start now refuses a job whose drive dropped under the floor since the last look.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "Start now refuses a job whose drive dropped under the floor since the last look" (`src/main/services/render-queue/scheduler-m3-review.test.ts`) is removed, and the test passes.
