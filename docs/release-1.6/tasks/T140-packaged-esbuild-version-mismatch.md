# T140: In the packaged build, door TSX source submits always fail (esbuild version mismatch)

Milestone: M6 · Type: fix · Depends on: none · Seriousness: high

## What is wrong
Found by worker 57 (review T41, plan section 4 gates run on an unpacked package built from release-1.6 babe9ce9 with `electron-builder --win --dir`). Every door submit that sends TSX source is refused with "The source does not compile. (field: source)", for a source that compiles in the dev build. The app tests door-source, door-download, door-follow, door-asset-refused and door-mcp all fail on it against the packaged exe; file-path submits work.

Cause, reproduced outside the app: the packaged app has two esbuild binaries. `app.asar.unpacked/node_modules/esbuild` is 0.25.0 (main's own esbuild), and electron-builder hoists Remotion's nested `@esbuild/win32-x64` 0.28.1 (from `@remotion/bundler/node_modules`) to `node_modules/@esbuild/win32-x64`, moving 0.25.0 under `esbuild/node_modules`. The main bundle's banner (electron.vite.config.mjs) sets `ESBUILD_BINARY_PATH` to `node_modules/@esbuild/win32-x64/esbuild.exe` by name. So main's esbuild 0.25.0 starts a 0.28.1 binary:

    X [ERROR] Cannot start service: Host version "0.25.0" does not match binary version "0.28.1"

`door/source-compile.ts` (and `source-imports.ts`) turn that into the generic "does not compile" with nothing logged, so the cause never shows in the log either (Error handling rule). Other main-process esbuild users go through the same path and are likely broken in the package too (tsx-transpiler, shot-bundle, kit-bundler, pack-package, transpiler-fingerprint); not checked one by one here. Whether 1.5.3's installer has the same layout was not checked.

## What a fix must achieve
In the packaged build, main's esbuild runs with a binary of its own version, so a TSX source submit through the door renders (plan step 5 gate), and the other main-process esbuild users work. For example: align esbuild with the version Remotion ships (one version in the shipped tree), or point ESBUILD_BINARY_PATH at the binary that belongs to the esbuild package main loads. A compile step that fails for a reason other than the source (the service did not start) logs the real error and says so plainly, instead of "The source does not compile".

## Done when
- [x] On an unpacked package (`electron-builder --win --dir`), e2e/door-source.spec.ts and e2e/door-mcp.spec.ts pass against the packaged exe
- [x] An esbuild failure that is not a compile error is logged with its message
- [x] The expected-failure mark on "every shipped @esbuild/win32-x64 has the version of the shipped esbuild package" (scripts/check/review-t41-packaged-esbuild.test.ts) is removed, and the test passes (or, if the fix points the binary path instead of aligning versions, the test is replaced by one that checks the packaged binary matches the esbuild main loads, and that one passes).

## Result (worker 58)
- Fix: esbuild pinned to 0.28.1, the version @remotion/bundler 4.0.548 pins, so npm keeps one esbuild in the shipped tree (lockfile: no nested esbuild under @remotion/bundler or vite; only electron-vite's dev-only 0.25.12 stays). The packaged `app.asar.unpacked/node_modules/esbuild` and `@esbuild/win32-x64` are both 0.28.1. `scripts/after-pack-check.cjs` now fails the build when the shipped esbuild and its win32 binary differ (checked against the real package, and refuses a missing binary).
- Errors: `door/source-compile.ts` `compileRefusal` - an esbuild failure without the source's own errors (service did not start) is logged with its message and refused as the app's problem (500, "The source could not be checked because the app's TSX compiler did not run..."), not "does not compile"; used by the compile and import-reading steps (source-imports `sourceImportRefusal`), passed through source-store and submit-render. Tests: source-compile.test.ts, source-store.test.ts.
- Proof: `electron-builder --win --dir` into D:\tmp-w58\dist from this tree; door-source, door-download, door-follow, door-asset-refused, door-mcp all PASS against the packaged exe (5/5, 6.5 min, via a temporary launch switch not committed). TSX Creator transpiler (tsxValidate IPC) in the package: valid TSX passes, broken TSX gives esbuild's own syntax error. queue-order and restart specs ran their whole bodies in the package (order kept across a restart; a job the app closed on twice is failed) and failed only in cleanup (the packaged app stays in the tray after close, so the profile was locked). Update-waits and step-6 gates not run (VIDTSX_E2E seams are off in a package).
- Hasan's installed 1.5.3 (C:\Users\hasan\AppData\Local\Programs\VidTSX Studio, files read only): same mismatch - esbuild 0.25.0 at the top, @esbuild/win32-x64 0.28.1 hoisted, 0.25.0 nested under esbuild/node_modules, and the main bundle sets ESBUILD_BINARY_PATH to the hoisted 0.28.1 exe.
- The vendor bundles (resources/vendor/*.js) are rebuilt by esbuild 0.28.1 (build-vendor runs in every smoke check).
