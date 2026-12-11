# Release 1.5 plan: ship what is built, with nothing broken

Written 2026-12-01. **Status: APPROVED 2026-12-01, running** (see the log, section 10).

Who does what: **H** = Hasan, **C** = Claude (a session he starts with this file).

## 1. Goal and the one rule

**Goal.** Put everything built since 1.1.1 into users' hands, then announce.

**What ships.** The branch `release-2.0` (tip `5b278cc9`), renamed **1.5.0**. It holds `main`,
the 25 bug fixes from the GPU test, the new look, the timeline and splash work, the new local
image and video engine, and the model licences. No new feature is built for this release.

**The rule ("nothing broken").** At the tag, every feature is in one of three states:

1. **Proven.** It was used on the built app and it worked. It ships as it is.
2. **Labelled.** It could not be proven now. It ships with a visible label in the app and a
   line in "Known issues" in the release notes.
3. **Off.** It failed and could not be fixed within a day. It is fixed or hidden before the tag.

Nothing ships unproven and unlabelled.

## 2. Where things stand (checked 2026-12-01)

| Thing | State |
|---|---|
| Public download | v1.1.1 (2026-11-01), 13 installer downloads |
| `main` = `origin/main` | `ee1f39af`, 643 commits past v1.1.1, never released. The GPU test on it found 25 bugs, 10 serious. Not releasable as it is |
| `release-2.0` | 148 commits on `main`, a clean fast-forward. Not merged, not pushed. No code change anywhere since 2026-11-19 |
| Gates on its tip (2026-11-19) | Type check passes (web 24 / node 8). Tests: 7,096 pass, 3 fail: two pass when run alone, one (`shot-module-resolver.test.ts`) fails about half its runs even alone. The packaged app builds and launches |
| What was never done on this build | Any end-to-end use. The 161-item hands-on test ran on `main`, 174 commits earlier, and 57 of its items never ran. The new engine never ran on a graphics card |
| vidtsx.com | Still the old site. Its download button gives "VidTSX Desktop v1.0.3" from another repo. Hasan redirects it to the GitHub repo for now (step 0.1) |
| This laptop | NVIDIA RTX A3000, 6 GB. 64 GB RAM. C: has 17 GB free, D: has 93 GB free. Hasan's own copy of the app is 1.1.1 |
| Updates | The app reads GitHub releases. A draft is invisible. A **pre-release** reaches only people who turned on "Receive beta releases" (the switch is in 1.1.1). That is how this plan rolls out |

Sources: `.vidtsx-temp\release-2.0\RUNLOG.md` ("END REPORT"), `.vidtsx-temp\bugfix\FIXLOG.md`
("End report"), and the GPU test log in the worktree `.vidtsx-temp\gpu-e2e\wt\docs\gpu-e2e\`.

## 3. Decisions for Hasan

The choice in bold is what the plan assumes. "Go with recommendations" accepts all of them,
except D8, which needs a plain yes because it spends money.

| # | Question | Assumed |
|---|---|---|
| D1 | Which build ships? | **`release-2.0`.** The smaller choice (`main` + only the 26 fixes) needs the same tests, keeps the old look, and its local video fix is also unrun |
| D2 | Version number | **1.5.0.** "2.0" stays free for the launch of the full V2 scope. The number is one commit; nothing in the app's text says "2.0" |
| D3 | App licence | **No change (FSL-1.1-MIT).** The PolyForm switch from August stays open for 2.0. A licence is fixed per version, so say now if 1.5 must change |
| D4 | Where is the clean-machine test (phase 7)? | **One Vagon session on Planet (T4), about 3 to 4 hours, about $4.** Needs: is the machine still there? If not: a spare Windows account on this laptop, or any second PC |
| D5 | Model licences (121 entries) | **Ship as recorded.** Hasan reads only the judgment calls (list in RUNLOG "For Hasan", item 4) during his sitting, phase 5 |
| D6 | The "BETA" label in the status bar | **Keep it** |
| D7 | Days between pre-release and "latest" | **2 days** of Hasan's own use |
| D8 | Paid smoke list, about $1 (phase 4) | **Needs a yes** |
| D9 | The old repo `hassancs91/vidtsx-desktop` (still serves v1.0.3) | **Archive it and point its README at the new repo** (H's click) |
| D10 | Small open items from the 2.0 run (draft label in file names, the unused workspace screen, and the like) | **Leave them for later** |

## 4. What ships, what is labelled, what stays off

**Ships (must be proven in phases 2 to 8):** Studio (edit, captions, transitions, filters,
export), TSX Creator and the TSX Builder, Flows (six built-in), Agents (four built-in), Images,
Videos, Transcribe, 3D, Assets and library search, AI Models with licences, the Queue, the new
look, updates from 1.1.x.

**Ships with a label:**

| Feature | Label in the app | Why |
|---|---|---|
| Local video (Wan models) | "Experimental" (already on: `local-video-experimental`) | Every Wan model failed in the last GPU test. The fix (new engine, few-step) is unrun. Phase 3 measures it on 6 GB; the label stays for 1.5 whatever the result |
| RTX 50 cards and the AI runtime | The app installs the CPU runtime and says so | The GPU build for these cards is not built. No RTX 50 card to test on |
| Local images on 12 to 24 GB cards | Fit badge + the line above Generate | Proven only if the Vagon session runs (step 7.4). Without it: a Known issues line |

**Stays off (already hidden in release builds):** text-based editing, the Decisions tester, the
LLM, Embeddings, Voice engine and Tools tabs, the custom provider form. The release build must
be made with no `VITE_FF_*` variable set. CI has none.

**Not in 1.5:** Split / PiP, Thumbnail Studio, the recorder, the later model plans, a Mac build,
code signing.

## 5. The steps

### Phase 0. Before any work (H, about an hour)

| # | Step | Done when |
|---|---|---|
| 0.1 | Redirect `vidtsx.com` and `www.vidtsx.com` to `https://github.com/hassancs91/VidTSX-STUDIO`. Use a temporary redirect (302), because the new site comes later. **Do not touch `cdn.vidtsx.com`** (the app downloads the AI runtime from it) **or the mail (MX) records** | C checks: both names land on the repo; a runtime file on the cdn still answers 200; MX records unchanged. The app is fine with it: its announcements feed ignores any answer that is not JSON |
| 0.2 | Revoke the Claude API key that leaked in the VM test. Rotate the provider keys typed on the VM: fal, BytePlus, OpenRouter, Cloudflare, AssemblyAI, ElevenLabs, TypeSafe | H says done |
| 0.3 | After the miner of 2026-11-08: run one full Microsoft Defender Offline scan (the scan of that day was stopped). From another device, check the GitHub account: password, 2FA, tokens, SSH keys, authorized apps. This laptop pushes the code that updates every user, and it holds the flow signing key | Scan clean; H says the account is checked. If the scan finds anything: stop, and make a new signing key before the release |
| 0.4 | Answer section 3 | Answers written in the log (section 9) |

### Phase 1. Make the branch ready (C, half a day to a day)

Work in the existing worktree `.vidtsx-temp\release-2.0\wt` (it has `node_modules`). Create the
branch `release-1.5` from `5b278cc9^` (the tip without the 2.0.0 bump); `release-2.0` stays as
it is. Records go in `.vidtsx-temp\release-1.5\` (`RUNLOG.md`, `handoffs\`).

| # | Step | Done when |
|---|---|---|
| 1.1 | Fix the test that fails alone (`shot-module-resolver.test.ts`, "Shot module cache write failed", a Windows file race). CI runs the tests before it builds, so today a tag can fail at random. Say whether the bug is in the product or only in the test | The file passes 20 runs in a row alone, and the cause is named |
| 1.2 | Two build chores from the 2.0 run: a `.gitattributes` rule for `resources/vendor/*.js` (the build rewrites their line endings), and the `npm ls` complaints (understand them; `npm ci` must stay clean) | Tree clean after a build; `npm ci` exit 0 |
| 1.3 | Version 1.5.0: `package.json` + lock; rename `docs/release-notes/2.0.0.md` to `1.5.0.md` and change its "2.0" wording; grep the docs and README for "2.0.0" | The app and the notes say 1.5.0 everywhere |
| 1.4 | Gates: `npm run check:types`, full `npx vitest run` (rerun a failing file alone before calling it a failure), `npm run check:links` | All pass; 0 real failures |
| 1.5 | Build the app locally, unsigned: `npm run build`, then `electron-builder --win dir --x64 --publish never`, 8 GB heap, signing variables removed, no `.env` flags, run detached, output on D: | `after-pack-check: ok`; `dist\win-unpacked` launches on its own profile and shows 1.5.0 |

### Phase 2. Prove the built app on this laptop (C drives, free, 1 day)

Run `dist\win-unpacked` with its own `--user-data-dir` on D: and a debug port. **First call sets
a scratch Studio projects folder**: a fresh profile reads Hasan's real projects otherwise. AI
turns use the Claude subscription already signed in on this laptop ("on your plan", no cost).

| # | Area | What is driven | Done when |
|---|---|---|---|
| 2.1 | Shell | First launch, splash, Home, every screen opened once | 0 console errors; hidden screens stay hidden; version 1.5.0 |
| 2.2 | Studio | New project, import (one 4K clip), proxies, local Whisper, Auto Cut, hand trim (also on a 2× clip), captions, a transition, a filter, a transparent overlay | Every step works; preview matches |
| 2.3 | Studio export | Standard on a profile that never exported; Fast and Fastest (this card's encoder); cancel one; reopen the project after a restart; package export and import | Files play, sound in sync; the export folder is created by the app |
| 2.4 | Studio assistant | One turn that cuts; one that places a sound from the library | Both land on the timeline |
| 2.5 | TSX Creator | A Quick build, an edit (new version), a template with audio, one 3D piece; render through the Queue; cancel, then Retry | Renders play; the bundling percent never passes 100 |
| 2.6 | Flows | Six built-ins read "Verified by VidTSX"; the Run form names prices; import an unsigned flow by button and by drop | The consent dialog shows; nothing installs on Cancel |
| 2.7 | Agents | Four built-ins verified; one agent turn | The turn finishes with its result |
| 2.8 | Assets | Import; search by words; Settings, Library search, Download; the four meaning queries from FIXLOG | "vectors N / N"; the chip reads Smart; the queries find their files |
| 2.9 | Transcribe | Local Whisper; restart; reopen; export SRT, VTT, TXT, JSON | Word times are still there after the restart |
| 2.10 | Images, Videos, 3D, AI Models | Screens, Save As, licence badges; download one small model with a conditional licence | Save dialogs open; the confirm shows once |
| 2.11 | Providers | Save a fake key, reopen, remove it | The key never comes back to the page (`llmProvidersGet()` holds no key) |
| 2.12 | Claude sign-in, mechanics only | Press Sign in; the console runs the bundled `claude.exe auth login`; close it; wait over an hour | The bundled `claude.exe` is still there, no `claude.exe.old.*` (the full first sign-in is step 7.1) |
| 2.13 | Quit | Close the app after all of the above | No leftover ffmpeg, engine, Python or claude process |

### Phase 3. Local AI on this laptop's 6 GB card (C drives, free, half a day to a day)

Downloads go to the test profile on D: (about 12 to 15 GB). Nothing here costs money.

| # | Step | Done when |
|---|---|---|
| 3.1 | Install the image and video engine (the CUDA build, about 976 MB) | It lists the A3000; `vidtsx-engine.json` says `cuda12`. Switching to the Vulkan build and back works |
| 3.2 | Local images: SD 1.5 and SDXL Lightning 1024², text and edit, a bulk of four | Images are filed. The line above Generate says what the app changed to fit the card |
| 3.3 | Flux.1 Schnell Q4 at 1024², once | An image; or the badge said "May not fit" beforehand and the failure message names something the user can do. Never a silent hang |
| 3.4 | A flow with a local image step, right after a restart, without opening Images first | The step runs (this was bug F1) |
| 3.5 | Local video: Wan 2.1 1.3B Q4 with its few-step file, the default clip (5 s, 480p) | A clip is filed; the time is written down (the target is 5 to 8 minutes). The log shows the few-step file and tiling, and no silent retry on the CPU |
| 3.6 | "Download files" on a Wan model that lacks its few-step file | Only that file downloads; the model then runs |
| 3.7 | Try to update the engine while a generation runs | The app refuses |
| 3.8 | Install the AI runtime (about 4.4 GB); then one TripoSR model and one background removal | The install's GPU self-test passes on this card; the 3D model and the cut-out are filed; 3D Save As works |

**A failure in 3.1, 3.2 or 3.8 blocks the tag**: an install button or a plain image has no label
to hide behind. A failure in 3.3, 3.5 or 3.6 is fixed if it is quick; otherwise the Known
issues say exactly what was seen on which card.

### Phase 4. Paid smoke (C drives after H's yes on D8, about $1, an hour)

Why: the fix that keeps keys out of the page changed how every key is stored and used. One
cheap call per kind of provider proves it. H pastes his keys into the **test** profile himself
(AI, Providers); C never sees them.

| Call | About |
|---|---|
| One cloud image on fal | $0.15 |
| One OpenRouter transcription (Whisper 1, the 5-minute panel file): the unrun fix O1 | $0.03 |
| One AssemblyAI transcript with speakers, 1 minute | a few cents |
| One Quick TSX build on a Claude API key | $0.08 to $0.24 |
| One 5-second cloud clip (Kling 2.5 Turbo Pro) | $0.35 |

Done when each call lands in its gallery and in AI, Usage at the price the app showed. Nothing
outside this list is spent.

### Phase 5. Hasan's sitting (H, 1 to 2 hours, on the same test build)

One sitting, at the end of the testing, as he asked before:

1. Edit one real recording from import to export. This is the real-video test that was put off.
2. Look at every screen in the new look. Watch and listen to what phases 2 to 4 produced.
3. Read the judgment calls in the licence ledger (D5), the 1.5.0 notes and the README.

Everything he finds goes on one list. C fixes, rebuilds and reruns only the checks a fix touches.

### Phase 6. Land it and publish a pre-release (C runs, H says "go" for each online step)

| # | Step | Done when |
|---|---|---|
| 6.1 | README becomes the landing page, since vidtsx.com points at it: one plain sentence on what the app does, real screenshots of 1.5 (it has no picture today), a Download link to the latest release, the SmartScreen line. H approves the text | Committed on `release-1.5` |
| 6.2 | Final gates on the tip (as 1.4); check all six flows and four agents still read "Verified" | All pass |
| 6.3 | **Go 1:** fast-forward `main` to `release-1.5` and push. The repo is public, so this is visible at once | `origin/main` = the release tip |
| 6.4 | **Go 2:** tag `v1.5.0`, push the tag. CI builds (types, tests, build, installer) and uploads a **draft** | CI green; the draft holds the installer, its blockmap and `latest.yml` |
| 6.5 | Smoke the CI installer from a 7-Zip extraction on its own profile (never installed over Hasan's copy): size and sha512 match `latest.yml`; it launches; the crash-reporting question appears on first launch (CI has the Sentry key) | All true |
| 6.6 | **Go 3:** publish the draft as a **pre-release**, with the notes | People on 1.1.1 with the beta switch off see nothing; `releases/latest` still says 1.1.1 |

From 6.6 on, Hasan can record content on the real build.

### Phase 7. A clean machine, on the real pre-release (one Vagon session; H starts the machine)

This is the first time anyone installs this build the way a new user will.

| # | Step | Done when |
|---|---|---|
| 7.1 | **New user.** A clean Windows account: browser, the repo, Releases, download, SmartScreen, install, first launch. Sign in to Claude from inside the app (H types his login on the Vagon desktop). One Quick build. One small Studio project exported. Leave it over an hour | Every step works with no help from outside the app; the bundled `claude.exe` is still there after the hour |
| 7.2 | **Upgrader.** A second clean account (the old `upgrader` account holds 1.9.0, which is higher than 1.5.0): install 1.1.1 from GitHub; make a project, change settings, save a key, install the old engine and one model. Turn on "Receive beta releases". Update | The update downloads and installs; the install time is written down (it showed nothing for 5.5 minutes last time); project, settings and key are intact. The engine row says "Update available"; after Update, a local image works |
| 7.3 | With the app closed, double-click a flow file and a project package | The app opens with the right dialog |
| 7.4 | The T4's 16 GB (the models are still on the machine if it was only stopped): Flux Schnell, an SDXL bulk of four, the Wan 1.3B clip, the fit badges, the runtime install | Results written next to the laptop's. A failure here becomes a fix or a Known issues line |
| 7.5 | Library search download and one meaning query on the installed build | "vectors N / N" |

If a step fails: fix on `release-1.5`, tag **1.5.1**, publish it as the pre-release, rerun the
failed step. A version number costs nothing.

If there is no Vagon machine: run 7.1 to 7.3 and 7.5 on a spare Windows account on this laptop,
drop 7.4, and add the Known issues line from section 4.

### Phase 8. Hasan's own copy (H, 2 days of normal use)

1. Zip `%APPDATA%\VidTSX Studio` first (restore it only into the same place).
2. Settings, Updates, turn on "Receive beta releases", check, download, "Restart & install".
3. Open real projects. Update the engine. Use the app for real work for D7 days.

If the beta switch does not find the pre-release, test the update with a local feed instead (the
method used on the VM, in the GPU test log), and tell C: the roll-out in phase 9 does not depend on it.

### Phase 9. Make it the latest release (H's go) and watch

| # | Step | Done when |
|---|---|---|
| 9.1 | **Go 4:** on the GitHub release, turn off "pre-release" and set it as latest | `releases/latest` says 1.5.0; a 1.1.1 with the beta switch off finds the update |
| 9.2 | Watch for 48 hours: crash reports (Sentry), GitHub issues, the download count | Anything serious gets a 1.5.1 from `release-1.5` |
| 9.3 | If something bad shows up: set the release back to pre-release. People who already updated stay on 1.5.0; nobody new gets it until the fix | (only if needed) |

### Phase 10. Ready to announce (H, with C's help)

- [ ] `releases/latest` is 1.5.0 and vidtsx.com lands on the repo.
- [ ] The README shows the new look and the Download link works from a phone and a PC.
- [ ] The release notes say what is experimental and list the known issues.
- [ ] The repo has a short description, topics, and one place to ask for help (issues, with a
      form that asks for the version and the log folder; a Discord link if he wants one).
- [ ] The old `vidtsx-desktop` repo points here (D9).
- [ ] Every piece of content says once: the installer is not signed yet, so Windows shows a
      warning; choose "More info", then "Run anyway".

## 6. What blocks the tag, and what does not

**Blocks:** a failure in install or first launch; opening, saving or exporting a project; a
Creator build or render; saving or using a key; the engine or runtime install; a plain local
image; the update from 1.1.1; any loss of a user's data.

**Does not block (it gets a label and a Known issues line):** local video speed or failures on
any card; Flux on a small card when the badge warned first; RTX 50 cards; cards of 12 to 24 GB
if the Vagon session does not run.

## 7. Rules for whoever runs this

- No commit outside the release branch. No push, merge, tag, publish or delete without Hasan's
  "go" for that one step. One "go" per online step.
- Never install a test build over Hasan's copy. Use a 7-Zip extraction and an isolated profile.
  Never open his real Studio projects from a test profile.
- Every build runs with `VIDTSX_AGENT_SIGNING_KEY` and all `CSC_*` variables removed, and with
  no `VITE_FF_*` flag. Nothing is signed unless Hasan asks.
- Test profiles, builds and downloads live on D:. C: is nearly full.
- Money: only the list in phase 4, only after his yes.
- Long builds run detached. Test output goes to a log file. A test file that fails in the full
  run is rerun alone before it counts as a failure.
- Long runs follow the orchestrator pattern he chose: one test agent at a time, each hands off
  with a file; only the orchestrator talks to him.
- His hands-on work is kept to the points marked H; nothing else waits on him.

## 8. Rough time (if no serious bug turns up)

| Part | Time |
|---|---|
| Phase 0 (H) | 1 hour |
| Phases 1 to 3 (C, mostly unattended) | 2 to 3 days |
| Phases 4 and 5 (H's part) | half a day |
| Phase 6 | half a day: **a pre-release he can record content on, about day 4** |
| Phase 7 | one session, 3 to 4 hours |
| Phase 8 | 2 days |
| Phase 9 | 10 minutes: **"latest" about a week after the start** |

These are estimates, not measurements. Each serious bug adds about a day.

## 9. After the release (not blocking)

The new site with fresh copy and `/app/feed.json` (in-app announcements stay silent until then);
the RTX 50 runtime build; local AI measured on 24 GB; turning the Experimental label off; the
Vagon teardown; the text-based editing pass; code signing; the licence question for 2.0.

## 10. Log

| Date | What |
|---|---|
| 2026-12-01 | Plan written after the readiness check. Hasan: vidtsx.com will redirect to the GitHub repo for now. Waiting for section 3 |
| 2026-12-02 | **Phase 1 done, phase 2 done (plan items 2.1 to 2.13, seven test agents, builds 1 to 3).** Five bugs fixed on `release-1.5` (cache-write race, fresh profile listed no provider, GPU encoder cached as "none", Gemini CLI image reported as refused, Transcribe Save As behind the window). Record: `.vidtsx-temp\release-1.5\RUNLOG.md`. **Hasan: test all image and video models on Vagon later.** So phase 3 on the laptop is cut to the basics that block the tag (3.1 engine install, one small local image, 3.8 AI runtime + one 3D model); 3.3, 3.5 and 3.6 and **every image and video model in the catalogue, one generation each** move to the Vagon session (step 7.4; the bigger Wan models need the 24 GB tier) |
| 2026-12-01 | **Hasan's answers:** section 3 = "go with recommendations" (D1 `release-2.0`, D2 1.5.0, D3 licence unchanged, D5, D6, D7, D9, D10 as assumed); D8 paid smoke list = yes; D4 the Vagon machine is still there; phase 0 security (0.2, 0.3) and the redirect (0.1) he does himself. "Focus on the app now and finish it." Phase 1 started |
