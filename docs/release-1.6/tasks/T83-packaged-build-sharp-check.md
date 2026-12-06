# T83: The packaged Windows build fails: the after-pack check wants a sharp file that sharp 0.35 no longer has

Milestone: M1 · Type: fix · Depends on: none · Seriousness: high (release blocker: no installer can be made, locally or in the release workflow)

## What is wrong
Found by review T05 (worker 15, 2026-12-06, building release-1.5.3 at 117f7ab4 on the Vagon GPU machine).
`npx electron-builder --win --dir --publish never` stops in afterPack:
`after-pack-check: 1 embedding-runtime problem(s): node_modules/sharp/lib/index.js is missing from app.asar`.
`scripts/embedding-runtime-check.mjs` (`REQUIRED_IN_ASAR`) still names `node_modules/sharp/lib/index.js`, but sharp 0.35.6 (T69's override) ships its code in `dist/` (`"main": "./dist/index.cjs"`); `lib/` holds only `index.d.ts`. The `npm run check` smoke test does not run electron-builder, so the check stayed green.
The app itself is fine: the `win-unpacked` folder electron-builder wrote before the hook failed launched on the T4 and generated an SD 1.5 and a MOSS-Image picture, and loaded multilingual-e5-small and embedded two texts (transformers + onnxruntime + sharp 0.35 on Electron 42 all load).

## What a fix must achieve
The after-pack check requires files that the installed sharp version really ships (for example, the file sharp's package.json `main` points to), still fails when sharp is left out of the asar, and `electron-builder --win` completes and writes the installer. Nothing else in the packaging rules is loosened.

## Done when
- [x] `npx electron-builder --win --publish never` completes on a clean `npm ci` of the branch and the installer launches
- [x] A test still fails the check when sharp is missing from the asar
- [x] The expected-failure mark on "every file the after-pack check requires exists in node_modules" (`src/library-search-engine/packaging-sharp-review.test.ts`) is removed, and the test passes.

## Fix (worker 17, 2026-12-06)
`scripts/embedding-runtime-check.mjs` now requires `node_modules/sharp/dist/index.mjs` (the ESM entry transformers imports) and `node_modules/sharp/dist/index.cjs` (package.json `main`) instead of `lib/index.js`. `packaging-sharp-review.test.ts` pins both to the installed sharp's own `main` / `exports["."].import`, so the next sharp layout change fails `npm run check` instead of the release build, and checks that a package without sharp still fails the after-pack check.
Proof on the laptop (D:, 8 GB renderer heap): `npm run build` then `npx electron-builder --win --dir --publish never` exit 0, with "after-pack-check: ok, library-search embedding runtime ships (transformers + onnxruntime-node + sharp)". `dist/win-unpacked/VidTSX Studio.exe` launched on its own profile and loaded its main window. The NSIS installer itself was not built or run here (Hasan's installed copy is on this laptop).

## Re-check on the Vagon GPU machine
- Build the full installer (`npx electron-builder --win --publish never` on a clean `npm ci`), install it on the clean machine, launch it, and run library search's Smart mode once (the sharp + onnxruntime path).

## Re-check result (worker 18, 2026-12-06, Vagon T4)
- PASS. release-1.5.3 @ c0f1aaca on the VM: clean `npm ci` + `npm run build` + `npx electron-builder --win --publish never` all exit 0; the log has "after-pack-check: ok, 137 builder-library packages unpacked" and "after-pack-check: ok, library-search embedding runtime ships (transformers + onnxruntime-node + sharp)". Installer VidTSX-Studio-Setup-1.5.2.exe (423 MB; version bump is the release step) installed silently (`/S`, ~4 min) for a NEW standard account (newuser18), launched from its Start-menu location on its own default profile: Home loads. Smart search once: multilingual-e5-small downloaded in the app (118 MB), 51 seeded sfx/music files indexed, vectors 51/51 in 4 s; on the Assets screen "night bird" → owl-hoot rank 1, "turning a book leaf" → page-flip rank 1, chip "Smart", no warn/error lines from search in the log.
- Not covered: the interactive (non-silent) installer pages, uninstall, and the update path.
