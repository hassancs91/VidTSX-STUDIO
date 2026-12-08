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
- [ ] On an unpacked package (`electron-builder --win --dir`), e2e/door-source.spec.ts and e2e/door-mcp.spec.ts pass against the packaged exe
- [ ] An esbuild failure that is not a compile error is logged with its message
- [ ] The expected-failure mark on "every shipped @esbuild/win32-x64 has the version of the shipped esbuild package" (scripts/check/review-t41-packaged-esbuild.test.ts) is removed, and the test passes (or, if the fix points the binary path instead of aligning versions, the test is replaced by one that checks the packaged binary matches the esbuild main loads, and that one passes).
