# T75: Port the archive code to tar 8

Milestone: later · Type: build

## Why
Hasan, 2026-12-05: for 1.5.3, GHSA-9239-v992-p74f (tar) is allowlisted (T48). The advisory is fixed only in tar 8, a rewrite that broke our archive extractor and the build tools (node-gyp, electron-builder, cmake-js want tar 7); tar 8.1.3 wrote an empty archive in worker 3's test. Details in T48-deps-tar.md.

## Done when
- [ ] The app's archive code runs on tar 8 (or the build tools support it), with tests for extract, corrupt archive and empty archive.
- [ ] GHSA-9239-v992-p74f is removed from the audit allowlist and `npm run check` passes.
