# T127: Door source can read any local media file through the bundle server's asset route

Milestone: M5 · Type: fix · Depends on: none · Seriousness: high (door, local file read)

## What is wrong
Found by worker 47 on 2026-12-08 while fixing T122 (read from the code, not yet demonstrated).
The bundle server's `/asset?path=` route serves any local media file with no gate, and `staticFile('<absolute path>')` in TSX is rewritten to that route. So TSX source sent through the door (T30) can still put a local image, video or audio file from anywhere on the drive into its render, and the caller can then download the render (T33). The T122 import guard does not cover this, because it is a runtime URL, not an import.

## What a fix must achieve
A render whose source came through the door (HTTP or MCP) can only load assets from its own stored source folder and the app's own bundled assets. Any other path through `/asset`, `staticFile`, `<Img src>`, `<Video src>`, `<Audio src>`, `file://` or an absolute/`..` path is refused, and the render fails with a plain message naming the refused path. In-app renders (TSX Creator, Studio, flows) keep working exactly as before.

## Done when
- [x] First, a test that demonstrates the hole on today's code (door source with `staticFile('<absolute path to a temp PNG outside the allowed folders>')` renders that picture), kept as the regression test.
- [x] After the fix, that test shows the render is refused with a plain message, for `staticFile`, a direct `/asset?path=` URL, and a `file://` URL.
- [x] A clean door source that uses its own relative assets still renders (door-source app test passes).
- [x] TSX Creator and Studio renders that use local assets still render (existing app tests pass).
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.

## Done (worker 48, 2026-12-08)
- Hole shown first by `e2e/door-asset-refused.spec.ts` on the unfixed code (built app, throwaway profile, a magenta PNG and a tone WAV made by the test outside every allowed folder): `staticFile('<absolute path>')`, `<Img src="/asset?path=...">` and `fetch('/asset?path=...')` rendered done with the magenta picture in the video (middle pixel 255,0,253), `<Audio src="/asset?path=...wav">` rendered done; only `file://` already failed. After the fix all five end in error with "This TSX tried to load "<the file>", which is outside its own files. ..."; a clean source (picture as a data: URL) still renders magenta; a source importing Tone.js is refused plainly.
- Fix (src/main/services/confined-bundle/): door source bundles are marked (`.door-confined` in the bundle folder, so it survives a restart) and every response under them carries a CSP that lets the page load only its own bundle path, the font proxy and data:/blob: (no `/asset`, `/asset-root`, preview server, Remotion's frame proxy, file:, internet); the browser reports refusals to `/door-refused/<bundle id>`. Renders of a confined bundle keep Chromium's web security on, and Remotion's Node-side downloads (audio mix, OffthreadVideo) go through an onDownload gate that allows only the bundle's own files and data:. Any refusal fails the job, removes the video and gives the plain message. Door source skips the absolute-staticFile rewrite and never runs Tone.js extraction (an app window with web security off). A global guard refuses forged `same-as...` media srcs that Remotion would read as file paths (every render).
- Not covered: door `filePath` submits (a TSX already on the box) are not confined, by design; `<OffthreadVideo>` and internet media no longer work in door source (DECISIONS.md, worker 48).
- Check: types PASS, unit tests PASS (7948 passed), secret scan PASS, smoke PASS 44/44 (incl. door-source, door-asset-refused, studio-export, TSX Creator/Studio screens), dependency scan FAIL only on T93's GHSA-343g-5v7x-x325 and GHSA-5qxq-cgm8-6j7r.
