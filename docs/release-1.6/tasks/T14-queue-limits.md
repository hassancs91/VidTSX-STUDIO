# T14: Limits: renders at once and cores left free

Milestone: M3 · Type: build · Depends on: T12

## What to build
Settings gets a "Render queue" section. The user sets how many heavy renders run at once (default 1) and how many cores to leave free (default 2). Renders run at low process priority, so the PC stays usable. Each running render gets the smaller of its own CPU setting and its share of the cores that remain. Plan step 2.

## Blocks
Race conditions

## Done when
- [ ] With the limit at 1, three jobs run one after another; with the limit at 2, two run together
- [ ] (Race conditions) Two requests at the same moment for the last item: exactly one succeeds. A test fires them together.
- [ ] On an 8-core machine with 2 cores left free and two renders running, each render is given 3 cores unless its own setting is lower
- [ ] Raising the limit while jobs wait starts the next job at once; lowering it never stops a running job
- [ ] Render child processes run at below-normal priority
- [ ] A limit of 0, a negative number or text is refused with a plain message and the old value stays

## How to test
- Code tests: slot counting, the two-jobs-one-slot race, core sharing for 4, 8 and 16 cores, settings validation.
- App test: set the limit to 2, queue three renders, watch two start; check the child process priority.

## Needs from you
None
