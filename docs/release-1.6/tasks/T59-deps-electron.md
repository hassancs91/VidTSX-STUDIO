# T59: Fix the high advisories in electron

Milestone: none (found by T00's dependency scan) · Type: build · Depends on: T00

## What to build
`npm audit` reports 8 serious advisories in `electron` (a direct dependency), already present on main 33dcc9d7. Audit lists a non-breaking fix (`npm audit fix`). Move `electron` to a version without these advisories (a direct bump, a parent bump, or an `overrides` entry), keeping every other rule in CLAUDE.md (Remotion packages stay on one exact version; pin exact versions). If no safe version exists yet, say so in the report and leave the allowlist entries in place.

Advisories:
- GHSA-9f4c-93c8-jc8g (high): Electron: Sandboxed iframe can bypass the allow-popups restriction via the OpenURL navigation path
- GHSA-9qh4-3jw8-366w (high): Electron: <webview> can enable Node.js integration in Web Workers despite embedder restrictions
- GHSA-gr2m-v5gq-v685 (high): Electron: Windows opened from a sandboxed top-level document do not inherit its sandbox restrictions
- GHSA-h7rp-cf8h-j98x (high): Electron: Context isolation bypass via Function.prototype.bind hijack
- GHSA-hq2x-r82h-9wj4 (high): Electron drops inherited HTML sandbox restrictions for popups opened through OpenURLFromTab
- GHSA-j84w-jfhq-vhvj (high): Electron: File and HTTP protocol handlers allow cross-origin reads without corsEnabled
- GHSA-jr5w-w6x2-84p9 (high): Electron: Mitigation for compromised eMudhra intermediate certificates
- GHSA-v3j7-r9gq-3gjw (high): Electron: Custom protocol with supportFetchAPI but not corsEnabled allows cross-origin reads

## Blocks
Dependency scanning

## Done when
- [x] `npm run check:deps` no longer reports the ids above for `electron`
- [x] Their entries are removed from `scripts/check/audit-allowlist.json` and from the list in CLAUDE.md
- [x] `npm run check` passes, including the smoke test that starts the app

## How to test
- Run `npm run check` in the worktree. If the bump touches what the app does with `electron`, exercise that path in the running app as well.

## Needs from you
None

## Progress (worker 4, 2026-12-05) — unfinished
- electron pinned 42.11.18 (newest 41.x, 41.10.7, is still vulnerable). better-sqlite3 12.9.0 failed to compile against Electron 42's V8 (`v8::External::Value` signature), so it is pinned 12.11.1, which rebuilds clean via install-app-deps. Commit dcd8b2e6.
- 8 ids removed from the allowlist and CLAUDE.md. `npm run check` at dcd8b2e6: types 24/8 = baseline, unit tests 7197 passed, secret scan + smoke PASS on Electron 42; dep scan only tar (T48).
- Left: drive the real app (own --user-data-dir + port, docs/ui-automation-cdp.md) through the Electron-dependent flows: a settings/SQLite write + reread, the TSX Creator `<webview>` preview, a Studio preview + a short render/export, a native-dialog stand-in, opening the code editor with a hover (T58's Monaco DOMPurify), close/reopen. Then tick the boxes. A packaged build (electron-builder 26.18 + Electron 42) is not done; the release task builds one.

## Result (worker 7, 2026-12-05): done
App pass on Electron 42.11.18 (built app from 00332412, `electron.exe .` on its own profile + port 9373; driver kit copied to `.vidtsx-temp/release-1.5.3/t59-test/drive`, t59*.mjs + g8-studio.mjs):
- Settings/SQLite: `settingsSetRenderTimeout(123)` + output folder + Studio root written; after close and reopen `settingsGet` read 123 s and the same folders back.
- TSX Creator: a file opened in Creator; the `<webview>` preview loaded from the module server (http://127.0.0.1:3200/preview) and played (00:00 -> 00:02.17). Render Settings > Render gave a valid MP4 (h264 1920x1080, 300 frames, aac, 10.05 s, libx264).
- Code tab (Monaco): hovering `interpolate` showed the hover widget "import interpolate", rendered as markdown (T58's DOMPurify alias works). Screenshot runs/2026-12-05/shots/t59-monaco-hover.png.
- Studio: new project, media pool Import through the `VIDTSX_MEDIA_PICK` native-dialog stand-in (2 clips), proxies + waveforms + thumbnails, preview played 4 s at 60 fps with 0 dropped frames and a seek landed on the right frame, Export > Standard 1080p gave a valid MP4 (h264 1920x1080, 720 frames, aac, 24.0 s).
- Close/reopen: the app closed cleanly over `window.close()` in 1-3 s each time and reopened with its state.
- The app log has no errors. The only warning: the first render could not download Remotion's headless Chrome (storage.googleapis.com sent no data; curl failed the same way, so it is the network, not Electron). The worktree got the same Chrome 144.0.7559.20 copied from another worktree's node_modules/.remotion. After that failure, later renders in the same app session failed at once with the same error until the app was restarted. That is a pre-existing Remotion behaviour (it caches the failed download), not something T59 changed.
