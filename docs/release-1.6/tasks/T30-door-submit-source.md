# T30: Submit TSX source instead of a file

Milestone: M5 · Type: build · Depends on: T29

## What to build
A caller on another machine has no file on the box, so it can send the TSX source itself. The source must be one self-contained file that uses only the packages the app ships, with media given by URL. Plan step 5.

## Blocks
Path & upload safety

## Done when
- [ ] A self-contained TSX source renders to a file
- [ ] (Path & upload safety) The source is stored under a generated name in the box's own work folder, away from the app's source files, and a caller-given name containing `../` cannot escape that folder
- [ ] Source that imports a relative file or a package the app does not ship fails with a message that names the import
- [ ] Source that does not compile fails the job with the compiler's first error, not a stack trace
- [ ] The stored source file is removed when the job's row is cleared

## How to test
- Code tests: storage name and folder, the import check, the compile error path, cleanup.
- App test: submit a small composition as source with `curl` and play the result.

## Needs from you
None
