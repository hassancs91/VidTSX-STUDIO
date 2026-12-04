# T29: Submit a render by file path, and see the queue

Milestone: M5 · Type: build · Depends on: T28

## What to build
An outside app submits a render: a TSX file on this machine, the composition, props and output settings. It gets a job id at once with the job's place in the queue. It can ask for one job's status and list the queue. The job appears on the Queue screen as "outside" with the name the caller gave. Its file goes to `Videos\VidTSX\outside` unless the caller names a path inside an allowed folder. Plan step 5, decision D10.

## Blocks
Background jobs, Guessable IDs, Path & upload safety, Pagination

## Done when
- [ ] (Background jobs) Slow work the user does not watch runs outside the request. The user gets an immediate response and can see whether the job finished or failed.
- [ ] A submitted file renders with its relative imports and assets, as it would from TSX Creator
- [ ] (Guessable IDs) Ids in links and API responses are not counting numbers. Changing an id by one finds nothing.
- [ ] Status for an unknown id gets 404
- [ ] List shows every job, in-app ones included, with source, state and progress
- [ ] (Pagination) Long lists load a page at a time. No request returns every row.
- [ ] With no output path, the file is written under `Videos\VidTSX\outside`, and that folder is created if missing
- [ ] (Path & upload safety) An output path outside the allowed folders, or one containing `..` that leaves them, is refused with 400 and nothing is written
- [ ] A missing file, an unknown composition or a bad codec gets 400 with a message that names the field
- [ ] The caller's name is shown on the row as given, cut to 60 characters

## How to test
- Code tests: request validation for every field, output path rules, status and list, paging.
- App test: a script submits a render of a sample TSX file and polls status until done; the row shows in the Queue screen.

## Needs from you
None
