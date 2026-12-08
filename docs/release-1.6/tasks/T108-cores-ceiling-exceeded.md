# T108: Two renders together use more cores than "Cores to leave free" allows

Milestone: M3 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by review T21 (worker 33, 2026-12-08), code read and unit test. PLAN step 2: "Cores to leave free ... is the ceiling for all renders together." A render's share is fixed when it starts and counts only the renders already running. With the limit at 2 on an 8-core PC with 2 left free, the first render starts alone with 6 cores and the second gets 3: 9 cores for renders, more than the 8 the PC has. T14's done box ("each render is given 3 cores") is ticked, but its test asserts 6 and 3. The same happens after Start now when the forced job is light or pausing is unavailable, and when a paused render resumes beside the one that took its cores.

## What a fix must achieve
The cores given to renders running at the same time never add up to more than total cores minus cores left free (for example: share by the lane's limit, or by the renders that will run together), and each render still gets at least 1 core and at most its own setting. T14's test is corrected to match its done box.

## Done when
- [ ] With the limit at 2 on 8 cores with 2 left free, the two renders' shares add up to 6 or less.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [ ] The expected-failure mark on "two renders running together never get more cores than the cores left after \"cores to leave free\"" (`src/main/services/render-queue/scheduler-m3-review.test.ts`) is removed, and the test passes.
