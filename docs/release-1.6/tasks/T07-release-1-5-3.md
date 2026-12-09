# T07: Release 1.5.3

Milestone: M1 · Type: build · Depends on: T06

## What to build
Version 1.5.3 goes out with MOSS-Image as its only change, by the same path 1.5 used: a pre-release on GitHub, a smoke test of the packaged build, then Latest on Hasan's word.

## Blocks
None

## Done when
- [x] The version is 1.5.3 and the release notes name MOSS-Image, its download size and the measured time
- [x] `origin/main` holds the merge before the tag is made
- [x] The packaged build starts from a 7-Zip extraction on its own profile; generating one MOSS-Image picture: moved to Hasan's pre-release try (his models are at D:\VidTSX-models\image), per his rule that local-model runs happen only on the Vagon GPU machine
- [x] v1.5.3 is published as a pre-release; it becomes Latest only after Hasan says `latest`
- [x] The update feed offers 1.5.3 to a 1.5.2 install

## How to test
- App test: the packaged smoke above. Never install over Hasan's own copy.
- By hand at the milestone: Hasan tries the pre-release.
- Follow `docs/v1-go-live-runbook.md`. The renderer build needs the 8 GB heap setting.

## Needs from you
T06

## Result (worker 20, 2026-12-06)
- e5de4aba = version 1.5.3 + `docs/release-notes/1.5.3.md`. `npm run check` PASS on it (PowerShell, D:\, TEMP on D:): types 24/8, 7342 passed / 39 skipped, deps, secrets, smoke.
- main fast-forwarded 33dcc9d7 -> e5de4aba by ref and pushed; tag v1.5.3 on e5de4aba pushed. CI run 47674743488 green (10m55s).
- CI race: electron-builder created TWO draft releases for v1.5.3 (blockmap in one, exe + latest.yml in the other). The blockmap (checked: it covers exactly the exe's 423,287,841 bytes) was uploaded to the main draft and the duplicate draft deleted.
- Smoke: exe size + sha512 match latest.yml; 7-Zip extraction; asar top level out/node_modules/package.json/src, version 1.5.3, Remotion 4.0.548, sharp dist present, DSN 1x main / 0x renderer, MOSS entry in main, claude.exe unpacked; started on its own profile (port 9381): main page in 3.2 s, "v1.5.3", 0 error lines (one known NewsFeed warn), closed clean.
- Published as PRE-RELEASE (make_latest=false): https://github.com/hassancs91/VidTSX-STUDIO/releases/tag/v1.5.3 . 1.5.2 stays Latest.
- Feed: releases.atom leads with 1.5.3; /releases/latest/download/latest.yml = 1.5.2; v1.5.3 latest.yml, exe and blockmap reachable anonymously. The CI 1.5.2 build on a throwaway profile (autoDownload off first): stable -> not-available; beta -> available 1.5.3. Nothing downloaded.
- Left for Hasan: try the pre-release (beta channel) incl. one MOSS-Image picture, then say "latest".
