# T07: Release 1.5.3

Milestone: M1 · Type: build · Depends on: T06

## What to build
Version 1.5.3 goes out with MOSS-Image as its only change, by the same path 1.5 used: a pre-release on GitHub, a smoke test of the packaged build, then Latest on Hasan's word.

## Blocks
None

## Done when
- [ ] The version is 1.5.3 and the release notes name MOSS-Image, its download size and the measured time
- [ ] `origin/main` holds the merge before the tag is made
- [ ] The packaged build starts from a 7-Zip extraction on its own profile and generates one MOSS-Image picture
- [ ] v1.5.3 is published as a pre-release; it becomes Latest only after Hasan says `latest`
- [ ] The update feed offers 1.5.3 to a 1.5.2 install

## How to test
- App test: the packaged smoke above. Never install over Hasan's own copy.
- By hand at the milestone: Hasan tries the pre-release.
- Follow `docs/v1-go-live-runbook.md`. The renderer build needs the 8 GB heap setting.

## Needs from you
T06
