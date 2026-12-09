# T60: Fix the high advisories in extract-zip

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 2 serious advisories in `extract-zip` (pulled in by other packages), already present on main 33dcc9d7. Audit lists via @remotion/cli@4.0.548. Move `extract-zip` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-7pqw-9j4j-h8q3 (high): extract-zip allows arbitrary file writes through symlink archive entries
- GHSA-jmr9-qjv8-65gv (high): extract-zip unvalidated symlink path traversal

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `extract-zip`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `extract-zip`, exercise that path in the running app as well.

## Needs from you
None

## Result (worker 8, 2026-12-05)
- All 21 Remotion packages moved together to exact 4.0.548 (package.json, src/shared/constants.ts, CLAUDE.md). `@remotion/renderer@4.0.548` no longer depends on extract-zip (it ships its own extract-zip-archive); `npm ls extract-zip` is empty. Both ids removed from the allowlist and CLAUDE.md; `check:deps` 0 serious, 44 allowlisted.
- Follow-on fixes for the new Remotion: VideoConfig now needs `defaultSampleRate` (audio-pass, webp-render), `makeDownloadMap(sampleRate)` in a test, ShotTimebase re-resolves the video config through `Internals.VideoProvider`, the tsx-shot inner Sequence carries an explicit length, the vendor bundles were rebuilt and electron-builder.yml unpacks the new `@remotion/effects`.
- `npm run check` PASS (types 24/8, 7197 tests, deps, secrets, smoke). Run with TEMP/TMP on D: because C: had 4.1 GB free and install-build.test.ts reads the real free space of os.tmpdir().
- Real app (own profile, port 9373): Creator webview preview plays, Render > MP4 gave a valid h264 1920x1080 300-frame 10 s file; Studio Export Standard 1080p gave a valid h264+aac 720-frame 24 s file. First render downloaded Chrome headless shell 158.0.8127.2-remotion-v3 from remotion.media. Not exercised live: a Studio export with a TSX shot (covered by shot-timebase.test.ts, which renders through the real Remotion Player).
- ws (T73): 4.0.548 bumps the renderer's ws to 8.21.0, fixing GHSA-96hv-2xvq-fx4p but not GHSA-37g9-w4hg-h9qr (<8.23.0). zod (T74): Remotion now uses zod 4.6.7, but the app's direct zod is still 4.3.6. Both need their own fix.
