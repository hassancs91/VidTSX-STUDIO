# Plain wording: the plan

Goal: every text a user sees is short, plain and useful. It does not name our
tools, show a raw error, or read like AI wrote it.

The findings are in [AUDIT.md](AUDIT.md) (about 340 items, by screen).
Status: planned 2026-12-12, decisions made the same day. P0 and P1 are merged and shipped in 1.6.1 (2026-12-14).
P2 is not built. Hasan moved it to the release after 1.6.1 (2026-12-14), which changes D5 below.

## Wording rules

1. Say what happened or what the control does, then what to do next. Stop there.
2. One sentence for a hint or tooltip, two at most for a dialog. If it needs more, the screen needs the fix.
3. No em dashes in UI text. Use a full stop or a comma.
4. No reassurance lists ("never X, Y or Z"). State a privacy fact once, where the user decides.
5. Name a tool or vendor only when the user picks it, pays for it or signs in to it (OpenAI, fal, Claude, Flux). Licence names stay where the law needs them.
6. No internal words, file names, ids, exit codes or paths. A path is fine when the user chose that folder.
7. Same thing, same name, on every screen (table below).
8. Privacy text stays true. Shorter is fine, vaguer about what is sent is not.

| Today | Use |
|---|---|
| the door | outside access |
| Studio agent, the AI, the builder | the assistant (Studio); Motion (builds) |
| preview proxy, 540p preview copies | preview copy |
| GPU encoder, NVENC / QSV / AMF | graphics card (faster export) |
| VRAM, CPU offload | graphics memory; runs slower |
| master lane | main track |
| composition | video, or motion graphic |
| bundling | preparing |
| relink | find the original file |
| vectors, rerank | search index; AI sorting |
| manglings, keyterms | common misspellings; names to get right |
| knobs | settings |
| sd-cli, stable-diffusion.cpp | local image engine |
| AI runtime, Python + PyTorch | AI tools for this computer |
| whisper.cpp | Whisper |

Examples:

- Crash prompt. "Send a report when the app crashes? It includes the error details, app version and Windows version. It doesn't include your projects or prompts. You can change this in Settings."
- Import failure. Was `clip.mov: ffprobe exited with code 1: ...`. Now "clip.mov couldn't be read. The file may be damaged or in a format VidTSX doesn't support."
- Crash-report row in a build without reporting: "Not available in this version."

## How errors will work

Today 202 places in 74 files under `src/main/ipc` return `err.message`, and 27 of
those files do not log the failure. Another 125 places in `src/renderer` and
`src/features` show `err.message`.

A blanket replacement would be wrong: many of those messages are good ones we wrote
("A folder with this name already exists"), and it would turn them into "Something
went wrong". So the code has to know which messages were written for users.

- `UserError` (in `src/shared/errors/`): an error whose message was written for the user. Existing classes that already carry user text (`PackageReadError`, `FeedbackInputError` and similar) extend it, after their messages are read one by one.
- `toUserMessage(err, fallback)`: a `UserError` passes through; a short table handles common causes (offline, disk full, no permission, file in use, file missing, key refused, rate limit); anything else gets the handler's own fallback sentence.
- `failWith(log, err, fallback)` for IPC handlers: logs the full error, then returns the user message. One line per handler replaces the copied pattern.
- The renderer gets the same function for errors thrown on its side, including Electron's "Error invoking remote method" wrapper.

Must not break:

- **Code that reads error text.** `flow-render.ts` looks for "cancel", `download-engine.ts` for "HTTP 5", `remotion-bundler.ts`, `finishing.ts` and the offthread retry match engine text. Convert only at the last step before the screen, never at the throw.
- **The assistant and agents.** They need the technical error to fix their own mistakes. Agent tool results keep it; only what the chat shows changes.
- **Outside access.** Its error texts and status codes are used by scripts. Out of scope unless the same text also shows in the app.
- **Stored values.** Labels change; setting values, tool ids, step ids and file names on disk do not.

## Phases

Each phase is one branch, merged on its own with `pnpm run check` passing.

**P0. Rules and guard.** Put the wording rules in `UI_SPEC.md` and one line in `CLAUDE.md`.
Add a test that parses the source for UI text (JSX text, `title`, `label`, `placeholder`,
`aria-label`, `description`) and fails on banned words and em dashes. Today's hits go in a
baseline file that may only shrink. It cannot see text built in the main process or judge
tone, so it stops regressions; it does not replace reading.

**P1. The embarrassing ones.** Small and safe, could ship alone.
Crash prompt and row, news row, "the door", LearnWithHasan examples, the "media-in-shots
lands" label, "Tested marks a model...", "System tab" hint, "hello-world flow", Content
Safety page, AI runtime texts, quit and update dialogs, the Motion screen's Debug tab (D3), the TSX screen's new name (D4).
Licence text moves out of tooltips to the existing licence lines and
`THIRD_PARTY_NOTICES.md`; check each notice is still shown before removing it.

**P2. Errors.** The biggest gain and the riskiest phase.
1. Build `UserError`, `toUserMessage`, `failWith`, with tests.
2. Convert by area, worst first: Studio import and export; render queue and bundler; image, video and Python engines; transcription; downloads and installs; AI providers and sign-in; packages and library; the rest.
3. Convert the 125 renderer places.
4. "See the log for details" (32 lines mention the log, and only command renders have a button to open one): add "Copy details" to error boxes (D1) and drop the sentence.
5. A test that fails on a new `err.message` returned from `src/main/ipc`.

Each area gets one test with a known failure and one with an unknown failure.

**P3. Settings, Home, AI Models, dialogs.** Audit sections 3, 4, 6, 13. Includes the graphics setting (D2).

**P4. Studio.** Audit sections 5 and 10, plus the Studio feedback feature, which the audit did not cover. The largest text phase: about 110 em-dash lines, the cut-style labels, cut review, import and export dialogs.

**P5. Everything else.** Assets, transcription, render queue, Motion, Video / Image / 3D Studio, agents, flows (sections 7, 8, 9, 11, 12, 14, 15). The preset form's typed step syntax becomes a list of steps with a picker; that is a UI change, not a text change, so it can be split out.

**P6. Check in the app.** Walk each screen in the running app, force the main failures (bad file, offline, wrong key, cancelled render), read every text once, look for cut-off labels. Empty the baseline or note why an entry stays. Update tests and user docs that quote old text.

P1 and P2 do not depend on each other. P3, P4 and P5 can run in any order after P0.

## Decisions (Hasan, 2026-12-12)

| | Decision |
|---|---|
| D1 | The technical error goes behind a "Copy details" button on error boxes, never printed. One exception: the Motion screen shows code errors behind "Show details", because the code is the user's. |
| D2 | The graphics picker becomes Automatic, Graphics card, Processor (slower). A saved older value keeps working and shows as "Custom". |
| D3 | The Motion screen's Debug tab is hidden in release builds and stays in dev. |
| D4 | The "TSX" screen is renamed "Motion" in the menu, Home and "Open in...". |
| D5 | P0 to P2 ship in the next release, the rest in the one after. |

## Not in scope

Screens hidden behind dev flags, text sent only to an AI model, log lines, translation.
