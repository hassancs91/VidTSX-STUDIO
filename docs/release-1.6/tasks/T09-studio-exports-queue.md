# T09: Studio exports run from the main-process queue

Milestone: M2 · Type: build · Depends on: T08

## What to build
A Studio export goes through the new queue on every export engine, with the same options and the same result as before, including the proxy draft source, the keep-rendered-video path and the Check A/V button on the finished row. Plan step 1.

## Blocks
None

## Done when
- [ ] An export on each export engine finishes with a playable file
- [ ] A draft export from the preview proxies still works
- [ ] Check A/V on a finished export row still runs and shows its verdict
- [ ] An export whose output folder cannot be created fails with a plain message, and the next job starts
- [ ] Cancelling an export mid-render leaves no running browser or ffmpeg process

## How to test
- Code tests: the export job's options reach the engine unchanged (engine id, verify engine, export source).
- App test: seed a Studio project on disk, export it once per engine, cancel one mid-render.

## Needs from you
None
