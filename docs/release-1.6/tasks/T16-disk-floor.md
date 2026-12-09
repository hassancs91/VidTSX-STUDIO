# T16: Renders wait when the disk is nearly full

Milestone: M3 · Type: build · Depends on: T14

## What to build
Before a job starts, the box checks the free space on the drive it writes to. Under the floor (default 5 GB, set in Settings) the job stays waiting and shows why. Jobs that write to other drives carry on. Plan step 2.

## Blocks
None

## Done when
- [ ] With the floor above the free space, the job stays waiting and its row says it waits for disk space and on which drive
- [ ] A job writing to another drive with enough space starts while the first one waits
- [ ] When space is freed, the waiting job starts without a click
- [ ] If the free space cannot be read, the job starts and the failure is logged
- [ ] A floor below 0 or not a number is refused with a plain message

## How to test
- Code tests: the check with a fake free-space reader, per-drive behaviour, the unreadable-drive case.
- App test: set the floor above the real free space, queue a render, lower the floor, watch it start.

## Needs from you
None
