# Tasks: MOSS-Image (1.5.3) and the render box (1.6.0)

Plan: [../PLAN.md](../PLAN.md). Status lives only in this table.

## Milestones

- **M0, Safety net:** one command checks types, tests, a smoke test of the app and two scans.
- **M1, MOSS-Image, release 1.5.3:** download MOSS-Image in one click and generate a picture; the card shows the measured time. Ends with the 1.5.3 release.
- **M2, The queue moves to the main process:** TSX Creator renders, Studio exports and agent renders run from the new queue; kill the app mid-render and the job restarts.
- **M3, Queue options:** limits, cores left free, disk floor, priority and reorder, pause and resume the queue, Start now, and pausing a running render if the spike passes.
- **M4, The app's own renders and the tray:** flow and media renders appear in the same queue; close the window and the render carries on in the tray.
- **M5, The door:** turn it on in Settings; a script and a Claude Code session submit renders, follow progress, cancel and download.
- **M6, Own-command jobs and release 1.6.0:** a repo's own render command runs through the box after one approval. Ends with a whole-app review and the 1.6.0 release.
- **deps, Dependency fixes:** one task per package with serious advisories that T00's scan found on main 33dcc9d7 (allowlisted for now). Hasan 2026-12-05: fix before 1.5.3, so T44-T74 now sit in M1 and T05 waits on them.

## Tasks

| ID  | Title                                                    | Milestone | Type   | Depends on                        | Status | Note               |
|-----|----------------------------------------------------------|-----------|--------|-----------------------------------|--------|--------------------|
| T00 | Set up the safety net                                    | M0        | build  | none                              | done   |                    |
| T01 | MOSS-Image generates an image from files on disk         | M1        | build  | T00                               | done   |                    |
| T02 | MOSS-Image is in the catalogue with a one-click download | M1        | build  | T01                               | done   |                    |
| T03 | Start the GPU test machine                               | M1        | you    | none                              | done   | Planet T4, 2026-12-05 |
| T04 | Measure MOSS-Image and set its limits                    | M1        | build  | T02, T03                          | done   | T4 + laptop measured |
| T05 | Review milestone 1                                       | M1        | review | T01, T02, T04, T44-T74            | done        |                    |
| T06 | Give the go for release 1.5.3                            | M1        | you    | T05                               | done   |                    |
| T07 | Release 1.5.3                                            | M1        | build  | T06                               | done   | pre-release; Latest waits on Hasan |
| T08 | A TSX Creator render runs from the main-process queue    | M2        | build  | T07                               | done   |                    |
| T09 | Studio exports run from the main-process queue           | M2        | build  | T08                               | done   |                    |
| T10 | Agent renders follow the queue directly                  | M2        | build  | T08                               | done   |                    |
| T11 | Jobs survive a restart                                   | M2        | build  | T08                               | done   |                    |
| T12 | Review milestone 2                                       | M2        | review | T08, T09, T10, T11                | done   | worker 26: T94-T103 |
| T13 | Spike: can a running render be paused?                   | M3        | build  | T12                               | done   | PASS, byte-identical; pause-spike.md |
| T14 | Limits: renders at once and cores left free              | M3        | build  | T12                               | done   |                    |
| T15 | Light jobs run beside a heavy render                     | M3        | build  | T14                               | done   | stills at once: Settings |
| T16 | Renders wait when the disk is nearly full                | M3        | build  | T14                               | done   | default 5 GB, recheck 10 s |
| T17 | Priority, reorder and where a job came from              | M3        | build  | T12                               | done   | page 50, max 100 |
| T18 | Pause and resume the queue                               | M3        | build  | T14                               | done   | saved in settings-db |
| T19 | Start now                                                | M3        | build  | T14, T18                          | done   | not past disk floor |
| T20 | Pause a render that is already running                   | M3        | build  | T13, T19                          | done   | worker 32 |
| T21 | Review milestone 3                                       | M3        | review | T14, T15, T16, T17, T18, T19, T20 | done   | worker 33: T105-T109; worker 34 (screens): T110-T112; worker 36: T114-T115 |
| T22 | Flow renders go through the queue                        | M4        | build  | T21                               | done   |                    |
| T23 | Media renders and builder stills go through the queue    | M4        | build  | T15, T21                          | done   |                    |
| T24 | Close to the tray                                        | M4        | build  | T21                               | done   |                    |
| T25 | Start with Windows                                       | M4        | build  | T24, T116                         | done   | packaged + real sign-in proven by T116 (2026-12-09) |
| T26 | Quit and updates while rendering                         | M4        | build  | T24                               | done   |                    |
| T27 | Review milestone 4                                       | M4        | review | T22, T23, T24, T26                | done   | reviews T25 as built (boxes 1-2 wait on T116) |
| T28 | Turn the door on: port, token and refusals               | M5        | build  | T27                               | done   |                    |
| T29 | Submit a render by file path, and see the queue          | M5        | build  | T28                               | done   |                    |
| T30 | Submit TSX source instead of a file                      | M5        | build  | T29                               | done   |                    |
| T31 | Wait for a job and follow its progress                   | M5        | build  | T29                               | done   |                    |
| T32 | Cancel rights, safe retries and the waiting cap          | M5        | build  | T29                               | done   |                    |
| T33 | Download a finished render                               | M5        | build  | T29                               | done   |                    |
| T34 | The MCP server and the Claude Code setup command         | M5        | build  | T29, T30, T31, T32, T33           | done   | worker 45; live model session = T121 (you) |
| T35 | Review milestone 5                                       | M5        | review | T28, T29, T30, T31, T32, T33, T34 | done   | worker 46: T122-T126 |
| T36 | Run a project's own render command as a job              | M6        | build  | T35                               | done   | worker 49          |
| T37 | Approve a new command once                               | M6        | build  | T36                               | done   | worker 50          |
| T38 | The Claude Code hook that sends renders to the box       | M6        | build  | T36                               | done   | worker 50          |
| T39 | Install the hook and approve the first command           | M6        | you    | T37, T38                          | done   | Hasan 2026-12-09: hook stopped node render.mjs, approval asked, same command reran, other argument asked again (D:\vidtsx-hook-test) |
| T40 | Review milestone 6                                       | M6        | review | T36, T37, T38                     | done   | worker 51: T128-T132; worker 53: screens, T133-T136 |
| T41 | Review the whole app against the plan                    | M6        | review | T40                               | done   | worker 55: T137-T138; worker 57: T139-T140; worker 63 (Vagon): T141-T142 |
| T42 | Give the go for release 1.6.0                            | M6        | you    | T41                               | done   | Hasan 2026-12-09: go; nothing slips; pre-release first |
| T43 | Release 1.6.0                                            | M6        | build  | T42, T146                         | in-progress | worker 68 |
| T44 | Fix the critical advisories in cross-spawn               | M1        | build  | T00                               | done   | from T00 scan      |
| T45 | Fix the critical advisories in protobufjs                | M1        | build  | T00                               | done   | from T00 scan |
| T46 | Fix the critical advisories in proxy-addr                | M1        | build  | T00                               | done   | from T00 scan |
| T47 | Fix the critical advisories in simple-git                | M1        | build  | T00                               | done   | from T00 scan |
| T48 | Fix the critical advisories in tar                       | M1        | build  | T00                               | done   | allowlisted per Hasan (b35fba16), check PASS; tar 8 port = T75 |
| T49 | Fix the high advisories in @modelcontextprotocol/sdk     | M1        | build  | T00                               | done   | from T00 scan |
| T50 | Fix the high advisories in @xmldom/xmldom                | M1        | build  | T00                               | done   | from T00 scan |
| T51 | Fix the high advisories in adm-zip                       | M1        | build  | T00                               | done   | from T00 scan |
| T52 | Fix the high advisories in app-builder-lib               | M1        | build  | T00                               | done   | from T00 scan |
| T53 | Fix the high advisories in body-parser                   | M1        | build  | T00                               | done   | from T00 scan |
| T54 | Fix the high advisories in brace-expansion               | M1        | build  | T00                               | done   | from T00 scan |
| T55 | Fix the high advisories in browserslist                  | M1        | build  | T00                               | done   | from T00 scan |
| T56 | Fix the high advisories in builder-util-runtime          | M1        | build  | T00                               | done   | from T00 scan |
| T57 | Fix the high advisories in d3-color                      | M1        | build  | T00                               | done   | from T00 scan |
| T58 | Fix the high advisories in dompurify                     | M1        | build  | T00                               | done   | from T00 scan |
| T59 | Fix the high advisories in electron                      | M1        | build  | T00                               | done   | electron 42.11.18 (dcd8b2e6); app pass by worker 7 |
| T60 | Fix the high advisories in extract-zip                   | M1        | build  | T00                               | done   | Remotion 4.0.548, check + live render PASS |
| T61 | Fix the high advisories in fast-uri                      | M1        | build  | T00                               | done   | from T00 scan      |
| T62 | Fix the high advisories in form-data                     | M1        | build  | T00                               | done   | fixed by T52/T53; ids dropped 00332412 |
| T63 | Fix the high advisories in js-yaml                       | M1        | build  | T00                               | done   | from T00 scan      |
| T64 | Fix the high advisories in lodash                        | M1        | build  | T00                               | done   | from T00 scan      |
| T65 | Fix the high advisories in nanoid                        | M1        | build  | T00                               | done   | from T00 scan      |
| T66 | Fix the high advisories in path-to-regexp                | M1        | build  | T00                               | done   | fixed by T52/T53; ids dropped 00332412 |
| T67 | Fix the high advisories in picomatch                     | M1        | build  | T00                               | done   | from T00 scan      |
| T68 | Fix the high advisories in postcss                       | M1        | build  | T00                               | done   | from T00 scan      |
| T69 | Fix the high advisories in sharp                         | M1        | build  | T00                               | done   | from T00 scan      |
| T70 | Fix the high advisories in source-map-js                 | M1        | build  | T00                               | done   | from T00 scan      |
| T71 | Fix the high advisories in tmp                           | M1        | build  | T00                               | done   | fixed by T52/T53; ids dropped 00332412 |
| T72 | Fix the high advisories in vite                          | M1        | build  | T00                               | done   | from T00 scan      |
| T73 | Fix the high advisories in ws                            | M1        | build  | T00                               | done   | from T00 scan      |
| T74 | Fix the high advisories in zod                           | M1        | build  | T00                               | done   | from T00 scan      |
| T75 | Port the archive code to tar 8                           | later     | build  | T48                               | todo   | outside this run; Hasan 2026-12-05. When it lands, remove all 21 tar ids (incl. T93's GHSA-343g-5v7x-x325, GHSA-5qxq-cgm8-6j7r) from scripts/check/audit-allowlist.json and CLAUDE.md |
| T76 | An over-long prompt shows a raw Node error               | M1        | fix    | none                              | done   | review T05, medium |
| T77 | MOSS-Image's hard floors refuse the wrong machines       | M1        | fix    | none                              | done   | review T05, low-medium |
| T78 | The dependency allowlist ignores the package             | M1        | fix    | none                              | done   | review T05, low |
| T79 | family-presets.ts grew past 300 lines with four jobs     | M1        | fix    | none                              | done   | review T05, low |
| T80 | Laptop time on the MOSS card: no memory record, old plan | M1        | fix    | none                              | done   | Hasan: drop laptop time, T4 only |
| T81 | MOSS card hides why it is refused, still offers download | M1        | fix    | none                              | done   | review T05, low-medium |
| T82 | Image Studio model picker out of step with the library   | M1        | fix    | none                              | done   | review T05, low |
| T83 | Packaged build fails: after-pack check wants old sharp file  | M1        | fix    | none                              | done   | review T05, high (release blocker) |
| T84 | Truncated MOSS model/tokenizer: "Ready", then generic error   | M1        | fix    | none                              | done   | review T05, medium |
| T85 | Long prompt makes MOSS ~4x slower per step, no warning        | M1        | fix    | none                              | done   | review T05, low |
| T86 | Text-to-speech with empty or unsayable text crashes the app  | M1        | fix    | none                              | done   | review T05, medium |
| T87 | Local speech-to-text keeps only the first ~30 s of a file     | M1        | fix    | none                              | done   | review T05, medium-low |
| T88 | Local LLM and voice-model failures unlogged, raw text shown   | M1        | fix    | none                              | done   | review T05, low |
| T89 | Broken search model: raw tooltip, "building 0 / 0" forever    | M1        | fix    | none                              | done   | review T05, low |
| T90 | Damaged search model never reaches the Assets screen        | M1        | fix    | none                              | done   | review T05, low |
| T91 | Long-prompt hint says 5x slower; the T4 measures ~1.4x        | M1        | fix    | none                              | done   | review T05, low |
| T92 | TTS failure logs [object Object]; missing engine = "broken file" | M1     | fix    | none                              | done   | review T05, low |
| T93 | Decide on two new tar advisories (dependency scan red)  | M2        | you    | none                              | done   | Hasan 2026-12-09 chose a: both ids allowlisted, accepted until T75 (port to tar 8); worker 60 |
| T94 | Agent render retried from the Queue screen is never filed | M2       | fix    | none                              | done   | review T12, medium; worker 27 |
| T95 | Damaged render-queue database stops the app from opening  | M2        | fix    | none                              | done   | review T12, medium; worker 27 |
| T96 | Two renders of one composition in one second share a file | M2        | fix    | none                              | done   | review T12, medium; worker 27 |
| T97 | Finished renders kept twice; "cleared" lives in the window | M2       | fix    | none                              | done   | review T12, medium-low; worker 27 |
| T98 | A normal quit during a render counts as a crash           | M2        | fix    | none                              | done   | review T12, low; worker 27 |
| T99 | Retry keeps restart count; double Retry shows job waiting | M2        | fix    | none                              | done   | review T12, low; worker 27 |
| T100 | Failed render shows the engine's raw error text on the row | M2      | fix    | none                              | done   | review T12, low; worker 27 |
| T101 | Queue listener that throws is swallowed with no log line  | M2       | fix    | none                              | done   | review T12, low; worker 27 |
| T102 | agent-service.ts grew to 472 lines with the render code   | M2       | fix    | none                              | done   | review T12, low; worker 27 |
| T103 | Main window has no minimum size                           | M2       | fix    | none                              | done   | review T12, low; worker 27 |
| T104 | Fix the high advisory in unzipper                       | M3        | fix    | none                              | done   | found by worker 29; worker 32 |
| T105 | A failed pause can leave a render's processes suspended  | M3        | fix    | none                              | done   | review T21, high; worker 33 ; fixed worker 35 |
| T106 | Quick Pause/Resume/Pause: render suspended, queue thinks it runs | M3 | fix    | none                              | done   | review T21, medium; worker 33 ; fixed worker 35 |
| T107 | Pause can suspend a program that reused a dead helper's pid | M3     | fix    | none                              | done   | review T21, medium; worker 33 ; fixed worker 35 |
| T108 | Two renders together exceed "Cores to leave free"        | M3        | fix    | none                              | done   | review T21, medium; worker 33 ; fixed worker 35 |
| T109 | Start now can force a render under a just-filled disk floor | M3     | fix    | none                              | done   | review T21, low; worker 33 ; fixed worker 35 |
| T110 | Queue rows at the smallest window cut off and overlap     | M3        | fix    | none                              | done   | review T21, medium; worker 34 ; fixed worker 35 |
| T111 | Enter in a render-queue setting throws keyboard focus away | M3       | fix    | none                              | done   | review T21, low-medium; worker 34 ; fixed worker 35 |
| T112 | A still is labelled MP4 on its Queue row                 | M3        | fix    | none                              | done   | review T21, low; worker 34 ; fixed worker 35 |
| T113 | Check unit step red: T107's expected-fail test passes on retry | M3 | fix    | none                              | done   | review T21, high (check gate); worker 34; fixed worker 35 |
| T114 | TSX Creator waiting notice cut off at the smallest window | M3   | fix    | none                              | done   | review T21, low-medium; worker 36 ; fixed worker 37 |
| T115 | Queue screen shows old rows as current when a re-read fails | M3    | fix    | none                              | done   | review T21, low; worker 36 ; fixed worker 37 |
| T116 | Check Start with Windows on a real sign-in (packaged)    | M4        | you    | T24                               | done   | 2026-12-09: Hasan signed in as upgrader over tailnet RDP, steps 2-8 "worked correctly"; after his session the Run value was still present (he may have left the switch on) — not chased |
| T117 | Quit/update words promise a restart attached work never gets | M4 | fix    | none                              | done | review T27, medium-low; worker 41 |
| T118 | An unknown update failure shows its raw error text        | M4        | fix    | none                              | done   | review T27, low; worker 41 |
| T119 | User start lost while Windows starts the app minimized     | M4        | fix    | none                              | done   | review T27, medium-low; worker 41 |
| T120 | Uninstalling leaves the Start with Windows entry behind    | M4        | fix    | none                              | done   | review T27, low; worker 41 |
| T121 | Render from a real Claude Code session over MCP          | M5        | you    | T34                               | done   | Hasan 2026-12-09: real Claude Code session rendered hello (640x360, 60 f) via MCP |
| T122 | Door source can still read files outside itself (import check) | M5    | fix    | none                              | done   | review T35, high; worker 46 |
| T123 | Door "filePath" takes a network (UNC) path                | M5        | fix    | none                              | done   | review T35, medium; worker 46 |
| T124 | A caller-named output path replaces an existing file      | M5        | fix    | none                              | done   | review T35, low-medium; worker 46 |
| T125 | The shown door token is black on the dark surface         | M5        | fix    | none                              | done   | review T35, low-medium; worker 46 |
| T126 | No test forces Outside access loading/error states        | M5        | fix    | none                              | done   | review T35, low; worker 46 |
| T127 | Door source reads local media via the asset route         | M5        | fix    | none                              | done   | found by worker 47, high; worker 48 |
| T128 | Approval for "bun run x" / "node --opt v x" covers any script | M6 | fix    | none                              | done   | review T40, high; worker 51; done by worker 52 (exact-command rule) |
| T129 | Approved remotion-cli.js / npm-cli.js runs any code via args | M6  | fix    | none                              | done   | review T40, high; worker 51; done by worker 52 (safer rule, Hasan may loosen) |
| T130 | Command output kept with no limit (memory and disk)       | M6        | fix    | none                              | done   | review T40, medium; worker 51; done by worker 52 |
| T131 | Render hook misses everyday rewordings                    | M6        | fix    | none                              | done   | review T40, low-medium; worker 51; done by worker 52 |
| T132 | Approval prompt can switch command under the user's click | M6       | fix    | none                              | done   | review T40, low-medium; worker 51; done by worker 52 |
| T133 | Approved command's "outputPath" hands any folder file to the door | M6 | fix    | none                              | done   | review T40, medium-high; worker 53; done by worker 54 |
| T134 | Focus drops to the page when the shown ask goes away       | M6        | fix    | none                              | done   | review T40, low-medium; worker 53; done by worker 54 |
| T135 | Approval prompt's terms and count are low contrast          | M6        | fix    | none                              | done   | review T40, low; worker 53; done by worker 54 |
| T136 | Back to an ask read before makes Approve live at once        | M6        | fix    | none                              | done   | review T40, low; worker 53; done by worker 54 |
| T137 | An MCP caller cannot reach the file it rendered          | M6        | fix    | none                              | done   | review T41, medium-low; worker 55; done by worker 56 |
| T138 | Retry on a refused command fails at once, never asks again | M6     | fix    | none                              | done   | review T41, low-medium; worker 55; done by worker 56 |
| T139 | No automated accessibility scan runs in the check        | M6        | fix    | none                              | done   | review T41, medium; worker 57; worker 59 |
| T140 | Packaged build: door TSX source submits fail (esbuild mismatch) | M6 | fix    | none                              | done   | review T41, high; worker 57 |
| T141 | A page window.close() leaves no window; a second launch shows none | M6 | fix | none | done | review T41, low; worker 63; fixed by worker 64 |
| T142 | Start-with-Windows read-back logs an error on a working entry | M4 | fix | none | in-progress | review T41/T116, low; worker 63; worker 64: fix + unit tests done, packaged record (box 2) open |
| T143 | A re-made main window is not fully wired (monitor, updater, page close) | M6 | fix | T141 | done | worker 64 leftover, filed by orchestrator; worker 65: fix + unit + app tests; worker 66: check passes after T144 |
| T144 | Atomic JSON write gives up too soon on a locked file (agent sessions) | M6 | fix | none | done | found by worker 65, filed by orchestrator; done by worker 66 |
| T145 | Queue screen misses its empty state after "Clear completed" under load | M6 | fix | none | done | orchestrator's final check, filed by orchestrator; worker 67: test waited on a stale row; fixed the spec |
| T146 | Release CI fails its unit tests on the runner's short temp path | M6 | fix | none | done | release CI failure, filed by orchestrator; worker 69: 3 test assumptions + CRLF test; product: door and own-command output paths compared in real form |
