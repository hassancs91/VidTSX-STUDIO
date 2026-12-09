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
- [ ] The update feed offers 1.6.0 to a 1.5.3 install, and the update keeps the queue

## How to test
- App test: the packaged smoke above. Never install over Hasan's own copy.
- By hand at the milestone: Hasan uses the pre-release.
- Follow `docs/v1-go-live-runbook.md`. Update STATUS.md.

## Needs from you
T42
