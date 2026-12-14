# Release 1.6.1: plan

> Written 2026-12-14 for a new session to carry out from start to finish.
> State at writing: `main` = 337523bc, 3 commits ahead of `origin/main`
> (db0f7402). `package.json` still says 1.6.0. Nothing below is built yet.

## Decided by Hasan, 2026-12-14

- 1.6.1 goes straight to **Latest**, not to a pre-release first.
- Export folder and export speed (`docs/studio/EXPORT_FOLDER_AND_SPEED_PLAN.md`)
  **wait for a later release**.
- The false refusal at export (step 1) **is in 1.6.1**.

Needs his answer before the release:

- **Error messages (plain-wording P2).** Decision D5 in
  `docs/plain-wording/PLAN.md` put P0 to P2 in "the next release". P0 and P1
  are in main; P2 is not built, and the plan calls it the riskiest phase.
  Recommended: move P2 to the release after 1.6.1. Do not build it here
  unless he asks.

Each outward step (push, tag, publish) needs his word in that session.

## Order of work

1. Fix the false refusal, then show the same refusal early.
2. Finish the release notes and set the version.
3. Run the full check on the final code.
4. Hasan tries it.
5. Push, tag, let CI build the draft.
6. Test the packaged draft, including the update from 1.5.4.
7. Publish as Latest, verify, record.

## Step 1. Fix: export refuses shots that only show code on screen

### What happens

`collectImportSpecifiers` in `src/shared/studio/shot-lint.ts` searches the raw
text with regular expressions. A line such as `import fs from 'node:fs'` inside
a multi-line template literal counts as a real import, so export refuses the
shot. The preview plays it, because it never runs this check.

Found 2026-12-14: all 33 shots of `first-ai-agent-full-video` were refused at
export (`prepareShotSource` in `src/main/services/studio/export-entry.ts`).

### What was measured while planning

`docs/release-1.6.1/import-check-probe.mjs` compares today's check with one
that reads the imports from esbuild's parser:

| Source | Today | Parsed |
|---|---|---|
| Shot versions in the project (202 files) | 148 refused | 0 refused |
| Same project, older copy (212 files) | 130 refused | 0 refused |
| Template text, block comment, JSX text | refused | accepted |
| Real `require` or `import()` inside `${...}` | **missed** | found |
| Real import over several lines | **missed** | found |
| `import{a}from'three'`, second statement on a line | **missed** | found |

So today's check is wrong in both directions. Parsing costs about 35 to 40 ms
a shot. Run it again with:
`node docs/release-1.6.1/import-check-probe.mjs <project folder>`.
Delete the probe when the fix has its own tests.

### Design

- **No new dependency.** `readImports` in
  `src/main/services/door/source-imports.ts` already collects imports with
  esbuild. Move that part to one shared main-process service, for example
  `src/main/services/source-import-reader.ts`, and have the door use it too.
  Keep the door's own rules (reach-outs, shipped packages) and its 400/500
  split as they are.
- **Ignore `react/jsx-runtime` when esbuild added it for JSX.** A shot that
  imports it by hand must still be refused (an existing test covers this).
  `jsx: 'preserve'` may avoid the added import; try that first.
- **The rules stay pure.** `src/shared` cannot run esbuild, so the functions
  there take the list of specifiers as an argument, and a main-process wrapper
  reads the list and calls them. Every place that runs the check is in main;
  the renderer only uses `describeImportReport` from `shared/studio/shot-import.ts`.
- **Remove the regular expressions and `inStringOnLine`**, so no caller can go
  back to the old check.
- A source that does not parse returns a plain syntax message, never "no
  imports".

Callers to move (they become async):

| File | Uses |
|---|---|
| `main/services/studio/export-entry.ts` (shots, caption template) | `lintShotSource` |
| `main/services/studio/shot-generator.ts` (`validateShotCode`) | `lintShotSource` |
| `main/services/studio/transition-packs.ts`, `pack-package.ts` | `lintShotSource`, `lintFilterSource` |
| `main/services/studio/filter-packs.ts` | `lintFilterSource` |
| `main/services/agents/tsx-deps.ts` | `lintShotSource` |
| `main/services/tsx-builder/build-check.ts` | `lintShotSource`, `lintCreatorImports` |
| `main/services/studio/shot-kit-pin.ts` (`shotUsesKit`) | `collectImportSpecifiers` |
| `shot-conform.ts`, `shot-reconcile.ts`, `shot-import.ts`, `project-package-import.ts` | `classifyShotImport` |

Search again before starting; this list is from 337523bc.

Look at, in the same change:

- `rewriteKitImport` in `src/shared/studio/shot-export.ts` is also a text
  replacement. A shot that shows `from '@vidtsx/kit'` on screen has that text
  changed in the export. `rewriteModuleSpecifiers` in
  `src/main/services/import-rewriter.ts` does this kind of job by parsing, but
  for compiled code, not TSX. Fix it if it is small, else file it.
- The stricter check can refuse a stored shot that slipped through before, for
  example one with a multi-line import of `three`. Run it over the built-in
  caption templates, transition and filter packs, and Hasan's projects (read
  only), and report any new refusal to him before shipping.

### Show the refusal early

- `handleStudioShotModule` (`src/main/ipc/studio-shot-module-handler.ts`) is
  where the preview asks for a shot. It also runs the export checks and
  returns an optional `exportProblem` message in `StudioShotModuleResponse`.
  The shot still plays.
- Export and preview call **one** function for the whole check (imports,
  default export, `compositionConfig`), so they cannot disagree.
- Keep the result with the cached module (same key: size, modified time,
  transpiler), so opening a project with 60 shots does not parse them again.
  A result cached by the old check must not be reused.
- The shot's card (`ShotCard.tsx`) shows a warning with the reason, and the
  Export dialog lists the shots on the timeline that will be refused. Text
  follows "Wording rules" in UI_SPEC.md.
- If this early warning grows past a day of work, ship the fix alone and
  tell Hasan. The fix is what the release needs.

### Done when

- [ ] Text in a multi-line template literal, a string, a comment or JSX text is never an import
- [ ] Still refused: static (also multi-line), bare, re-export, `import()`, `require()`, and both of those inside `${...}`
- [ ] Tests cover each line of the table above, a syntax error, and the preview and export giving the same answer
- [ ] All existing tests of the check still pass
- [ ] A shot that will be refused shows its warning before export, reachable by keyboard
- [ ] `first-ai-agent-full-video` (`D:\Scratch\first-ai-agent\projects\`) gets past the export check. Work on a copy, never on his project

## Step 2. Notes and version

`docs/release-notes/1.6.1.md` is drafted. Change it:

- [ ] Remove the DRAFT comment at the top.
- [ ] **Add a short summary of 1.6.0.** 1.6.0 was only a pre-release, so most
      people come from 1.5.4 and get the render queue, the tray, outside
      access and own-command renders with this update. "A small release on top
      of 1.6.0" is wrong for them. Say that outside access and the tray are off
      until turned on.
- [ ] Add the export fix from step 1.
- [ ] Add what is in main but missing from the notes:
  - H.264 renders no longer fail on a PC without an NVIDIA driver; they use the CPU (9e9b2736)
  - the render browser (about 130 MB) downloads in the background at startup (4c290e4b)
  - the app asks before a package from another publisher replaces an agent (57849925)
  - plainer text on the privacy, safety, update and quit screens (9cbceceb)
  - TSX Creator supports `@react-three/postprocessing` (f9f78809)
- [ ] Make the known-issues link a full GitHub URL; a relative link does not work on the release page.
- [ ] Set `package.json` to 1.6.1 (it holds the only version number to change).

## Step 3. Full check

`pnpm run check` (types, unit tests, dependency scan, secret scan, app tests)
on the final commit, from PowerShell. No full run is on record for main after
the merges of 2026-12-12 and 2026-12-13, so expect to fix things here.

- Read the `pnpm-worktree-junction-trap` memory first: a fresh install on this
  PC can leave a wrong `better-sqlite3`, and then every app test fails.
- App tests run with `VIDTSX_QUIET_WINDOWS=1`.
- New dependency advisories may have appeared. Do not add one to the allowlist
  without Hasan.

## Step 4. Hasan's own pass

His list, before the tag. Nothing is published here.

- [ ] Export `first-ai-agent-full-video`
- [ ] Feedback: a note, a drawing, "apply my feedback"
- [ ] Tags, search and filters on the project screen
- [ ] Preview speed (slider and Shift+comma / Shift+period)
- [ ] Library folder: move to another folder and back, with a copy of a small library

## Step 5. Push, tag, CI

On Hasan's `go`:

1. Push `main`, and check `origin/main` is the commit to be tagged.
2. Tag `v1.6.1` on it and push the tag. `.github/workflows/release.yml` builds
   and uploads a **draft**.
3. This is the first release run since the move from npm to pnpm (c1f1146b).
   A clean clone built and started correctly on this PC on 2026-12-11, but the
   workflow itself and the installer have not been run.
4. Known trap: CI tends to make **two drafts**, with the blockmap in the second.
   Move it into the real draft, then delete the empty one.
5. The draft must hold the `.exe`, the `.exe.blockmap` and `latest.yml`. The
   size and sha512 in `latest.yml` must match the `.exe`.

If CI fails, fix on main and move the tag only with Hasan's word.

## Step 6. Test the packaged draft

This replaces the pre-release period, so do not skip it.

- [ ] Extract the installer with 7-Zip and start the app on its own profile. Never install over Hasan's copy.
- [ ] The app says 1.6.1; one render from TSX Creator and one Studio export finish.
- [ ] A shot that shows code in a template literal exports.
- [ ] With outside access turned on in that profile, one outside render finishes. Use a free port: 47700 to 48500 refused to open on the old laptop.
- [ ] **Update from 1.5.4**, on a test machine or a separate Windows account: install 1.5.4, add settings, a project and queued jobs, then update to the draft build. Everything is still there. This is also the open box of `docs/release-1.6/tasks/T43-release-1-6-0.md`. A local update feed was used for this on the Vagon box on 2026-12-09. Vagon is started only by Hasan.

## Step 7. Publish as Latest

On Hasan's `latest`:

1. Publish the draft as Latest, with the notes minus their first heading as the body.
2. Check that `/releases/latest` is v1.6.1 and that `latest/download/latest.yml` says 1.6.1 without signing in.
3. Leave v1.6.0 as a pre-release.
4. An installed 1.5.4 is offered 1.6.1.
5. Check GlitchTip for new crash groups the same day and the day after.
6. Update STATUS.md, T43, and the status lines of `docs/plain-wording/PLAN.md` and `docs/studio/PROJECT_TAGS_AND_PREVIEW_PLAN.md`, which still say "not merged".

There is no way back to an older version for people who have updated. A bad
1.6.1 is fixed by a 1.6.2.

## Not in 1.6.1

- Export folder and export speed
- Audio Studio, the Speak tab (1.7)
- Port of the archive code to tar 8 (T75)
