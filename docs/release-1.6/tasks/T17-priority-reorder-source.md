# T17: Priority, reorder and where a job came from

Milestone: M3 · Type: build · Depends on: T12

## What to build
On the Queue screen the user gives a waiting job a priority (high, normal, low) and moves it up or down inside its level. Every row shows where the job came from (TSX Creator, Studio, flow, agent, or outside with the caller's name), its label, progress and result, and a waiting job shows why it waits. Plan step 2.

## Blocks
Transactions, Pagination

## Done when
- [ ] A high job starts before a normal one that was added earlier; inside a level the order on screen is the order of starting
- [ ] Move up and move down change the order, and the order is still there after a restart
- [ ] (Transactions) When a save with several steps fails partway, none of its steps stay saved. A test forces the failure.
- [ ] Every row shows its source; a waiting row shows its reason (limit, paused, disk space, needs approval)
- [ ] Moving the top job up, or a job that has already started, does nothing and shows no error
- [ ] (Pagination) Long lists load a page at a time. No request returns every row.
- [ ] With no jobs, the screen shows an empty state

## How to test
- Code tests: ordering by priority then position, reorder edges, a forced failure in the reorder save, paging of the job list.
- App test: queue four jobs, reorder and re-prioritise them, restart, and check the order.

## Needs from you
None
