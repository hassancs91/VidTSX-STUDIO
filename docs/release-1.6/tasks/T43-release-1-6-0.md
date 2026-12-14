# T43: Release 1.6.0

Milestone: M6 · Type: build · Depends on: T42, T146

## What to build
Version 1.6.0 goes out with the render box: a pre-release on GitHub, a smoke test of the packaged build, then Latest on Hasan's word. The README and the release notes explain the queue, the tray, the door and own-command jobs, and say plainly that the door is local only and off by default.

## Blocks
None

## Done when
- [x] The version is 1.6.0; the release notes cover the queue options, tray, door, MCP setup, own-command jobs, and whether a running render can be paused
- [x] `docs/render-box/` explains how to turn the door on, the calls, the MCP setup, and how to reach a box on a VPS through a tunnel
- [ ] `origin/main` holds the merge before the tag is made
- [ ] The packaged build starts from a 7-Zip extraction on its own profile, renders one job from the app and one through the door
- [ ] v1.6.0 is published as a pre-release; it becomes Latest only after Hasan says `latest`
- [x] The update feed offers 1.6.0 to a 1.5.3 install, and the update keeps the queue. Shown 2026-12-14 with 1.5.4 to 1.6.1 instead, because 1.6.0 stayed a pre-release; 1.5.3 to 1.6.0 itself was not run.
  - The update, on a test machine with a local feed holding the release files: an installed 1.5.4 downloaded 1.6.1, installed it and reopened by itself. Settings, a saved key, the project and the queue rows were kept, and 3 waiting renders finished in order. One waiting Studio export ended with an error; exporting the project again worked.
  - The offer, from the public GitHub feed after 1.6.1 became Latest: a 1.5.4 build found 1.6.1 in its own check about 30 seconds after the start, and Settings showed "Version 1.6.1 available". Nothing was downloaded or installed in this part.

## How to test
- App test: the packaged smoke above. Never install over Hasan's own copy.
- By hand at the milestone: Hasan uses the pre-release.
- Follow `docs/v1-go-live-runbook.md`. Update STATUS.md.

## Needs from you
T42
