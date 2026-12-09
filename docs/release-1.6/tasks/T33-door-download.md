# T33: Download a finished render

Milestone: M5 · Type: build · Depends on: T29

## What to build
A caller downloads the output of a finished job by its job id. This is how a caller on another machine, coming through a tunnel, gets its video without a shared disk. Plan steps 5 and section 5.

## Blocks
Path & upload safety

## Done when
- [ ] Download of a finished job streams the file with the right type and size
- [ ] The call takes a job id only; no parameter is used as a file path
- [ ] Download of a job that is not finished gets 409; of an unknown id, 404
- [ ] If the file was deleted from disk, the call gets 410 with a plain message
- [ ] A download that is cut off midway can be asked for again and completes

## How to test
- Code tests: each status code, a path-like id (`..%2F..`), the missing-file case.
- App test: a script downloads a finished render and the file plays.

## Needs from you
None
