# T08: A TSX Creator render runs from the main-process queue

Milestone: M2 · Type: build · Depends on: T07

## What to build
The render queue now lives in the main process. A render started from TSX Creator is stored, started and tracked there, and the Queue screen only shows what the main process tells it and sends commands back. Every open window sees the same progress. Old queue rows are kept. Work on a new branch `release-1.6` from `main` after 1.5.3 is merged. Plan step 1.

## Blocks
Databases, Migrations, Guessable IDs, Background jobs, Realtime updates

## Done when
- [ ] A render added from TSX Creator starts, shows progress and finishes with the window doing no scheduling
- [ ] (Databases) Data that must last is stored in a database and is still there after the app restarts.
- [ ] (Migrations) Every change to the tables is a migration file in the project, and a fresh database built from the migrations works with the app.
- [ ] An existing queue database from 1.5.3 opens with its rows intact
- [ ] GPU backend, hardware acceleration, encoder and report path are stored with the job and are still there after a restart
- [ ] (Guessable IDs) Ids in links and API responses are not counting numbers. Changing an id by one finds nothing.
- [ ] (Background jobs) Slow work the user does not watch runs outside the request. The user gets an immediate response and can see whether the job finished or failed.
- [ ] (Realtime updates) A change made in one window appears in another within seconds without a refresh, and the connection recovers after it drops.
- [ ] Cancel, retry and clear finished work from the Queue screen; cancelling a job that already finished shows a plain message
- [ ] A render that fails shows its error on the row and the next job starts

## How to test
- Code tests: the scheduler (one at a time, next job after done, failed and cancelled), the job store, the migration from a 1.5.3 database copy, and each IPC handler with mock IPC.
- App test: queue two TSX Creator renders, watch both finish; reload the window mid-render and see progress continue.

## Needs from you
None
