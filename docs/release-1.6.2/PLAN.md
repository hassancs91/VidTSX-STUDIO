# Release 1.6.2: plan

> Written 2026-12-15 for a new session to carry out from start to finish.
> **State: planned, decisions made 2026-12-15, nothing built.**
> State at writing (local refs, not fetched): `main` = 0200ccd1, 1 commit ahead
> of `origin/main` (a63fcb69). That commit holds records only (STATUS.md, T43,
> plan status lines). `package.json` says 1.6.1. Tag v1.6.1 is on 9754d77d.
> Hasan's dev app may be running from the main checkout.

## Decided by Hasan, 2026-12-15

- Scope: items 1 to 7 below, as release 1.6.2.
- Question 1: its own field (`doneAt`), with one "Hide done" switch.
- Question 3: yes, a click on empty track space moves the playhead.
- Question 4: "P2 core" only; the rest of P2 moves to the next release.
- Question 5: notification and honest text, plus the installer window spike
  that ships only if its Vagon test passes.
- Question 2 was not asked: build the recommendation (remembered) and tell him.

## The questions as they were asked

1. **"Done": its own field or a tag?** Recommended: its own field, `doneAt`
   (the date it was marked). A tag is free text ("done", "Done", "published"),
   so a single "Hide done" switch cannot rely on it, it would fill the tag list,
   and it cannot say when. See item 6.
2. **Is "Hide done" remembered after the app restarts?** Recommended: yes. It
   is a habit, not a search. The other filters stay for the session only.
3. **Does a click on empty track space move the playhead?** Recommended: yes.
   A click without moving moves the playhead there and clears the selection; a
   drag still draws the selection box. See item 7.
4. **How much of plain-wording P2 goes in 1.6.2?** P2 in full is 5 to 8 days
   (327 places in 82 IPC files, 146 in the renderer). Recommended: "P2 core" in
   1.6.2 (the helpers, the guard test, Studio import and export, the render
   queue, updates, the Export dialog texts), about 3 days. The other areas move
   to the next release. See item 5.
5. **What shows on screen during an update install?** Recommended: in 1.6.2, a
   Windows notification just before the app closes, and honest text in the
   confirm dialog. The installer's own progress window is a spike: it ships only
   if a Vagon test of 1.6.2 to a test 1.6.3 passes. See item 4.

Each outward step (push, tag, publish) needs his word in that session.

## Two facts to tell him before he decides

- **Items 1 and 4 do not help the update from 1.6.1 to 1.6.2.** The update is
  started by the old app, and an export waiting in 1.6.1 has its files in
  1.6.1's program folder. So a waiting export still fails once on the way to
  1.6.2 (with the new plain message), and that install still shows nothing on
  screen. Both fixes work from 1.6.2 onward. The notes must say so.
- **A second way to lose a waiting export exists today.** Every export prepare
  deletes export files older than 24 hours (`pruneOldEntries`,
  `src/main/services/studio/export-entry.ts:379`, `ENTRY_TTL_MS` at :45). An
  export queued more than a day ago (a paused queue, a long queue) loses its
  files when the user prepares another export. Item 1 fixes this too.

## Order of work

1. Item 1: a waiting export survives an update.
2. Item 2: outside change keeps unsaved edits and says so.
3. Item 7: drag the playhead like any editor.
4. Item 6: mark a project as done, hide done.
5. Item 3: compositionConfig and default export read by parsing.
6. Item 4: something on screen during the update install.
7. Item 5: plain-wording P2 core.
8. Fresh review after each rewrite (see "How to run").
9. Notes and version.
10. Full check.
11. Hasan's own pass.
12. Push, tag, CI draft.
13. Packaged test, then the update test from 1.6.1 on Vagon (Hasan starts it).
14. Publish as Latest on his word.

Bugs that lose work come first (1, 2), then what he asked for daily (7, 6), then
the deeper fixes. P2 is last because it is the biggest and the easiest to cut.

### Sizes

| Item | Size | Can be cut? |
|---|---|---|
| 1. Waiting export survives update | 1 to 1.5 days | No |
| 2. Outside change keeps edits | 1 day | No |
| 7. Playhead drag | 1 day (the ruler fix alone is 1 hour) | Click-to-seek can wait; the ruler fix cannot |
| 6. Done and hide done | 1 to 1.5 days | Yes, whole |
| 3. Parse compositionConfig | 2 days | Yes, whole |
| 4. Update on screen | Text and notification 2 hours; installer window spike 1 day plus Vagon | Spike yes |
| 5. P2 core | 3 days (full P2: 5 to 8) | Yes, by area |
| Reviews, notes, check, release steps | 2 to 3 days | No |

Total about 12 to 15 working days. If it grows, cut in this order: the item 4
spike, P2 areas after Studio and the queue, item 3, item 6.

## How to run

- One worker at a time, fresh general-purpose agent, 200K budget, wrap up near
  170K, a handoff file at the end of each. Only the orchestrator talks to Hasan.
- Records in `.vidtsx-temp/release-1.6.2/` (RUN.md, HANDOFF.md, RULES.md, logs/),
  as for 1.6.1. Copy `.vidtsx-temp/release-1.6.1/RULES.md` and update it.
- Work on a branch `release-1.6.2` from main. Local commits are free.
- **A fresh reviewer after each rewrite.** In 1.6.1 both reviews of the import
  reader found a real fault that 8,600 green tests missed. Reviewers get the
  diff, not the author's conclusion. Here: after items 1, 2, 3 and 5 at least.
- Every app start for testing sets `VIDTSX_QUIET_WINDOWS=1`. **It does nothing
  in a packaged build** (`quietWindowsOn` in `src/main/utils/quiet-windows.ts:11`
  returns false when packaged). A packaged app is started on a separate hidden
  desktop: `.vidtsx-temp/release-1.6.1/w8/drv/hidden.ps1`.
- Never build, install or run the full check while Hasan's dev app is open.
  Ask him once to close it.
- New user text follows "Wording rules" in UI_SPEC.md. Run
  `node scripts/check/ui-wording.mjs --update` after removing old hits.

## Step 0. Left from 1.6.1

- [ ] GlitchTip check of 2026-12-15: `node --env-file=.env .vidtsx-temp/release-1.6.1/w10/glitchtip.mjs`
      from the repo root, then tick the last box in `docs/release-1.6.1/PLAN.md`.
- [ ] Push 0200ccd1 (records only) on his word, or let it go out with 1.6.2.

## Item 1. A waiting Studio export survives an update

### What happens today

- The export's entry file and its context file are written to
  `<program folder>\resources\.vidtsx-temp\studio`: `entryDir()` in
  `src/main/services/studio/export-entry.ts:47` joins `getAppRoot()`, which is
  `path.dirname(app.getAppPath())` when packaged (`src/main/utils/paths.ts:8`).
  The context sits beside the entry (`exportContextPath`,
  `src/main/services/studio/export-engines/export-context.ts:18`).
- They are written when the Export dialog prepares the export
  (`handleStudioExportPrepare`, `src/main/ipc/studio-handlers.ts:544`), and read
  when the queue reaches the job, which can be after a restart.
- An update replaces the program folder. The job then fails at
  `missingBundleEntryMessage` (`src/main/services/bundle-entry-check.ts:20`,
  called from `src/main/services/remotion-bundler.ts:240`):
  `The composition file "studio-entry-....tsx" is missing from its project folder. ... restore it, or open the project again.`
  It names an internal file and asks the user to restore something they never
  saw. Retry fails the same way every time (W9, `.vidtsx-temp/release-1.6.1/w9/`).
- The 24 hour sweep (`pruneOldEntries`, export-entry.ts:379) deletes entries of
  exports that are still waiting.

### Design

- **New folder outside the program folder.** `getStudioExportEntriesDir()` in
  `src/main/utils/paths.ts`: `<userData>/studio-exports`. Not the temp folder:
  Windows cleans `%TEMP%` on its own, and the queue keeps jobs across restarts.
  `entryDir()` and `shot-stills.ts:131` use it.
- **This works for the bundler.** Packages and the `@shared` aliases resolve
  from the app path, not from the entry's folder
  (`src/main/services/bundle-webpack-override.ts:20`), and the bundle's
  `rootDir` stays `getAppRoot()` (remotion-bundler.ts:327). Bundles are already
  cached in userData (`getBundleCacheDir`). Prove it with a real export from
  the new folder, in dev and packaged.
- Caption, join and still entries (`caption-composition.ts:357`,
  `media/join-entry.ts:52`) are made when the job runs, so they can stay. Leave
  them unless the move is one line each.
- **The sweep never deletes an entry a queue job still names** (waiting,
  paused, running, or failed and retryable). Unnamed entries go after 7 days
  instead of 24 hours. The sweep also runs once at startup, after the queue is
  loaded, so old files do not pile up.
- **Plain message, and an honest Retry.** When a Studio export's entry is
  missing, the job fails with: "This export's prepared files are gone, often
  after an app update. Open the project and export again." The file name goes to
  the log only. Retry is not offered for this failure (the row says why), since
  it can never work. A user's own Motion file that is missing keeps a message
  that may name it, because the user chose that file (wording rule 6), but
  without "restore it".
- No rebuild of the entry from the project at run time: the export would no
  longer match what the user queued.

### Files

`src/main/utils/paths.ts`, `src/main/services/studio/export-entry.ts`,
`src/main/services/studio/shot-stills.ts`, `src/main/services/bundle-entry-check.ts`
(or the Studio path in `run-render-job.ts`), the queue's retry rules
(`src/main/services/render-queue/retry-job.ts`, `plain-render-error.ts`), the
Queue row in the renderer if Retry is hidden there.

### Risks

- A user folder with spaces or non-English letters in the path. Test one.
- An old 1.6.1 job still points into the program folder: it gets the new
  message once. Expected; say it in the notes.
- Disk use: entries now outlive a reinstall. The 7 day sweep covers it.

### Tests

- Unit: the entry dir is under userData; the sweep keeps a named entry and
  deletes an old unnamed one; a missing Studio entry gives the new message and
  is not retryable; a missing user file keeps its own message.
- Real export from the new folder in dev (a vitest that runs `createExportEntry`
  plus a real bundle, or the app tests).
- Program folder swap on this PC, as W8 rehearsed it: unpack the 1.6.2 build,
  queue an export with the queue paused, close, replace the program folder with
  a second unpacked copy, start: the export finishes.

### Done when

- [ ] Studio export entries and their context files are written under userData
- [ ] A waiting export finishes after the program folder is replaced
- [ ] The sweep never deletes an entry a job still names
- [ ] A missing entry shows the plain message, no file name, and no Retry
- [ ] A real export from the new folder finishes in dev and in the packaged build

## Item 2. An outside change keeps unsaved edits and says so

### What happens today

Since a7493572 the editor asks main every 1.5 s whether project.json changed
(`DISK_CHECK_MS`, `src/features/studio/hooks/useStudioProject.ts:11`). If it did,
`reloadFromDisk` (:50) loads the file and resets the timeline
(`EditorShell.tsx:391-406`). An edit not yet saved (autosave waits 600 ms) is
dropped, and undo is cleared. Main drops it too: a save is refused
(`project-writer.ts:179-182`) and a closing editor's hand-off is dropped
(:143-146). The toast says only "Project changed outside the Studio. Loaded it
again." (EditorShell.tsx:405). The error toast names `project.json`
(EditorShell.tsx:411).

### Design

- **Keep the dropped edit as a version.** At both refusal points in
  `project-writer.ts`, main has the editor's document in hand. Write it with
  `writeSnapshot` (`src/main/services/studio/snapshot-store.ts:86`) before
  refusing, and return the version's file name with `changedOutside`.
- **Flush before reloading.** When the disk check finds a change and autosave is
  dirty, `reloadFromDisk` first flushes. The save is refused, main keeps the
  version, then the reload runs. Nothing typed in the last 600 ms is lost.
- **Say what happened.** Nothing unsaved: "Another program changed this project,
  so it was loaded again." With a kept edit: "Another program changed this
  project, so it was loaded again. Your unsaved changes are kept under Versions,
  and undo starts over." With "Open Versions" on the toast if toasts support an
  action, else in the text only.
- **Error without the file name:** "This project was changed by another program
  and can't be read. Fix it or restore a version. The Studio won't save over it."
- Undo history is still cleared: old undo steps do not apply to the new document.

### Files

`src/main/services/studio/project-writer.ts`, `src/shared/ipc/types/studio.ts`
(the save response), `src/main/ipc/studio-handlers.ts` or
`studio-project-disk-handlers.ts`, `src/features/studio/hooks/useStudioProject.ts`,
`src/features/studio/components/EditorShell.tsx` (the two toasts).

### Risks

- Snapshot retention keeps the newest 20 (`SNAPSHOT_KEEP_RECENT`). An outside
  tool that writes often could push older versions out. Write a version only
  when the dropped document differs from the file on disk.
- The hand-off path runs after the editor closed; no toast can show. The version
  is still kept and logged.

### Tests

`project-writer-outside.test.ts`: a refused save and a dropped hand-off each
write one version with the editor's document; nothing is written when the
document equals the file. Hook test: a dirty editor flushes before reloading.
Toast texts: both cases and the error, no "project.json".

### Done when

- [ ] An unsaved edit dropped by an outside change can be restored from Versions
- [ ] The message says whether edits were kept and that undo starts over
- [ ] No message names project.json
- [ ] An outside change with nothing unsaved behaves as today

## Item 7. Drag the playhead like any video editor

### What happens today

Found by reading the code; **confirm in the running app first** (CDP, quiet
windows, `docs/ui-automation-cdp.md`).

- **The ruler is not really sticky.** `TimelineRuler` has `sticky top-0`
  (`src/features/studio/components/timeline/TimelineRuler.tsx:48`), but it sits
  inside a wrapper div that is exactly as tall as the ruler
  (`TimelinePanel.tsx:552`, the div with `onPointerDown={onScrubPointerDown}`).
  A sticky element only sticks inside its parent, so when the lanes scroll down
  the ruler scrolls away with them. With more tracks than fit, the only place to
  scrub is gone. This matches "only when that header is visible". The comment at
  TimelinePanel.tsx:524 says "the ruler is sticky", so this was meant to work.
- **The line can be grabbed, but barely.** `TimelinePlayhead` puts a grab strip
  along the line below the ruler: 9 px wide, invisible, `z-[5]`
  (`TimelinePlayhead.tsx:66`). It sits above clip bodies and below clip handles
  (trim, fade, joins at `z-10`/`z-20`). So it works only if you hit those 9 px,
  and not where a trim handle sits on the line (often, right after a split).
  The red head is `pointer-events-none`.
- **A click on empty track space does not move the playhead.** It starts the
  selection box (`TimelineLanes.tsx:69` to `useMarqueeSelect`); a click without
  moving clears the selection (`useMarqueeSelect.ts:168`). The space below the
  last track has no handler at all.
- A press on a clip selects it and starts a clip drag (`useClipDrag`).

### How common editors behave

From product knowledge; forum searches did not settle the exact click rules, so
treat the details as "usual", not quoted.

| | Ruler | Playhead line in tracks | Click on empty track space | Drag on empty space |
|---|---|---|---|---|
| Premiere Pro | Click or drag moves it; ruler stays on top | Not grabbable below the ruler | Clears selection; playhead stays | Selection box |
| DaVinci Resolve (Edit page) | Click or drag; ruler stays on top | Drag by the head | Clears selection; playhead stays | Selection box |
| Final Cut Pro | Click or drag | Skimmer follows the mouse | Moves the playhead, clears selection | Selection box |
| CapCut desktop | Click or drag | Line grabbable along its height | Moves the playhead | Selection box |

What all four share: the ruler never scrolls out of view, and dragging in it
always scrubs. The newer, simpler editors (CapCut, Final Cut) also move the
playhead on a click in empty space, and Hasan's request ("drag it like any video
editor") fits them.

### Design (recommended)

1. **Fix the sticky ruler.** Put `sticky top-0 z-20` on the wrapper div at
   TimelinePanel.tsx:552 (or make the ruler the direct child of the scrolling
   content). Check that the playhead line (z-30), the snap guide and the
   selection box still line up, and that the track header column (which follows
   with `translateY`) stays aligned.
2. **Easier to grab the line.** Widen the grab strip to about 13 px, show a thin
   highlight and the resize cursor on hover, and keep it below clip handles.
3. **Click on empty space moves the playhead** (his answer 3). A press on empty
   lane space, or below the last track, that ends without moving past the drag
   threshold seeks to that time and clears the selection. A drag past the
   threshold is the selection box, as today. Ctrl/Shift presses keep adding to
   the selection and do not seek.
4. **Clips unchanged.** A click on a clip selects it and does not move the
   playhead; a drag moves the clip.
5. Snap: a click-seek does not snap. Scrub keeps its edge auto-scroll.

Conflicts: (a) a trim handle on the playhead wins over the line, by design;
the user drags from the ruler or a few pixels away. (b) A click to deselect now
also moves the playhead; that is the cost of answer 3, and it is what CapCut
and Final Cut do. (c) The cut review layer (`CutRegionLayer`) has its own
pointer rules; a click inside a cut region stays a region click.

### Files

`src/features/studio/components/TimelinePanel.tsx`,
`timeline/TimelinePlayhead.tsx`, `timeline/TimelineLanes.tsx`,
`hooks/useMarqueeSelect.ts` (report "click without moving" with its point),
maybe a small pure helper for "seek or select" that can be tested alone.

### Tests

Component tests (Timeline is on CLAUDE.md's list): the ruler stays at the top of
the scroll view after a vertical scroll; a click on empty lane space seeks and
clears the selection; a drag draws the box and does not seek; a Shift click does
not seek; a click on a clip does not seek. One app test that scrolls a project
with many tracks and scrubs. Keyboard: the existing seek keys still work.

### Done when

- [ ] The ruler stays visible when the tracks are scrolled down
- [ ] The playhead can be dragged from the line anywhere down the tracks
- [ ] A click on empty track space moves the playhead (if he says yes)
- [ ] Clip select, clip drag, trim handles and the selection box work as before

## Item 6. Mark a project as done, and hide done projects

### What happens today

Projects have tags, search, filters and sort (1.6.1,
`docs/studio/PROJECT_TAGS_AND_PREVIEW_PLAN.md`). Tags live on `StudioProject`
and the summary (`src/shared/ipc/types/studio.ts:46-48`); the writer sets them
on a closed project (`setTags`, `src/main/services/studio/project-writer.ts:202`)
through `STUDIO_PROJECT_TAGS_SET`; the rules are pure in
`src/features/studio/services/project-filter.ts`; the filter state is kept for
the session in `useProjectFilter.ts:7`. There is no "done".

### Field or tag

Recommended: **its own field, `doneAt?: string`** (ISO date; absent = not done).

- A tag is free text. "done", "Done" and "published" would all mean done, and a
  "Hide done" switch cannot know which. A fixed field has one meaning.
- It keeps the tag list and its counts for real topics.
- It records when, so the card can say "Done 12 Dec" and a later sort can use it.
- The cost is small: one optional field, one IPC channel modelled on tags. Old
  files load as "not done"; the schema version does not change.

### Design

- `StudioProject.doneAt?` and `StudioProjectSummary.doneAt?`. One pure
  `normalizeDoneAt(raw)` in `src/shared/studio/` (a valid date string or nothing).
- New channel `STUDIO_PROJECT_DONE_SET` (`studio:project:done:set`), request
  `{ id, done: boolean }`. The handler checks the id like the tags handler,
  checks `done` is a boolean, and sets the date in main. It goes through the
  project writer (`setDone`), like `setTags`, so a closing editor's last save
  cannot undo it. `updatedAt` does not change.
- **Card:** a "Mark as done" / "Mark as not done" action beside "Edit tags", and
  a small "Done" chip. Done cards are slightly dimmed.
- **Project Settings** (project open): a "Done" switch; it saves with the
  document like the name.
- **Filter bar:** a "Hide done" switch. `ProjectQuery.hideDone`; `isFiltering`
  counts it, so "No projects match" and "Clear filters" work. Remembered across
  restarts (his answer 2) in the renderer's local storage; the rest of the query
  stays per session.
- Editing a done project leaves it done. Home's recent list is unchanged.
- A project package does not carry `doneAt`: an imported project starts as not
  done.

### Files

`src/shared/types/studio.ts`, `src/shared/ipc/channels.ts`,
`src/shared/ipc/types/studio.ts`, `src/main/services/studio/project-writer.ts`,
the project store's summary (`toSummary`), the tags IPC handler file, preload,
`project-filter.ts`, `useProjectFilter.ts`, `ProjectFilterBar.tsx`,
`ProjectCard.tsx` (it is 137 lines; move the action menu out if it grows),
`ProjectSettingsDialog.tsx`, the package export.

### Tests

Normalizer; handler (good request, `done` not a boolean, unknown id: nothing
written); writer (done survives a closing editor's save, `updatedAt` unchanged);
filter (hide done alone and with tags; all hidden shows "No projects match");
package round trip drops it; card action by keyboard.

### Done when

- [ ] A project can be marked done and not done from its card and in Project Settings
- [ ] "Hide done" hides them, is remembered after a restart, and "Clear filters" brings them back
- [ ] Bad input is refused and nothing is saved
- [ ] Old projects load as not done

## Item 3. compositionConfig and the default export, read by parsing

### What happens today

The 1.6.1 fix made imports come from esbuild's parse
(`src/main/services/source-import-reader.ts`, `readSourceImports` at :85). Two
checks still search raw text:

- `lintShotSource` in `src/shared/studio/shot-lint.ts:77` (`/export\s+default\s/`)
  and :83 (`/export\s+const\s+compositionConfig\s*=/`).
- `parseCompositionConfig` and `hasCompositionConfigExport` in
  `src/main/services/composition-config-parser.ts:23,31`. The first match of a
  regular expression wins, its body stops at the first `}` (no nested objects),
  and every `'` becomes `"` (:49), so `title: 'Hasan's'` breaks.

So a shot that shows `export const compositionConfig = {...}` on screen, above
its real one, gets the shown one: the wrong length or size, or a refusal. A shot
that shows `export default` but has none passes the lint and fails later. The
same text searches are in `findComponentExport` and `hasDefaultExport`, twice
(`tsx-transpiler.ts:43,77`, `composition-wrapper.ts:27,64`).

Callers of `parseCompositionConfig` (12, from 0200ccd1; search again):
`agents/tsx-deps.ts`, `composition-wrapper.ts`, `door/composition-file.ts`,
`studio/project-package-import.ts`, `studio/shot-bundle-finish.ts`,
`studio/shot-conform.ts`, `studio/shot-export-check.ts`, `studio/shot-generator.ts`,
`studio/shot-import-land.ts`, `tsx-builder/build-check.ts`,
`tsx-builder/build-seed.ts`, `tsx-transpiler.ts`.

### Can the 1.6.1 reader serve here?

Yes, mostly. `readSourceImports` already compiles the source with esbuild and
runs es-module-lexer's `parse` on the output (`collectSpecifiers`, :72). The
same `parse` returns the module's **exports** (names and where each is declared),
at no extra cost. Text inside strings, template literals, comments and JSX is
never an export there.

### Design

- Extend the reader (or a sibling `source-shape-reader.ts` that shares its
  compile) to return `exports: string[]`: `hasDefault` and `hasConfig` come from
  it.
- **Reading the config value:** compile with esbuild (`minifySyntax` folds
  `5 * 30` to `150`), find the real `compositionConfig` declaration from the
  export's position, and read its object with a small literal reader: numbers,
  strings, booleans, nested objects skipped. No `eval`, no `new Function`.
  Anything else is "cannot be read", with a plain reason.
- One async `readCompositionShape(source)` in main returns
  `{ ok, hasDefault, config | null, componentName }`. All 12 callers move to it.
  The shared lint takes the export list as an argument, like the specifiers.
- Remove the regular expressions, as 1.6.1 did with the import ones.
- `hasCompiled` in the export check (shot-export-check.ts:41) avoids a second
  compile for a shot the preview just compiled; keep that for the shape too, or
  cache by content hash.
- **rewriteFontUrls** (`src/main/services/font-proxy-rewrite.ts:33`, pattern at
  :12): any quoted Google Fonts URL is rewritten to the local font proxy, also
  one shown on screen as text. Bundled shots carry real font URLs as plain
  strings (`@remotion/google-fonts`), so a parse cannot tell real from shown.
  Effect: a code demo that shows such a URL shows the proxy URL in the export.
  Recommended: leave it, note it in "Not in 1.6.2".

### Risks

- A stricter read can change the length of a stored shot that worked by luck.
  Sweep as 1.6.1 did (`.vidtsx-temp/release-1.6.1/w1/sweep.mjs`): built-in
  templates, packs, exemplars, Hasan's projects (read only), old answer against
  new. Report every changed length or new refusal to him before shipping.
- Sync callers become async (`tsx-transpiler` transpile path, the wrapper).
- Speed: about 35 to 40 ms a shot was measured for the import read; the shape
  should reuse that compile, not add one.

### Tests

Shown config above the real one; shown `export default` with no real one;
nested object; apostrophe in a string; `durationInSeconds`; `as const` and
`satisfies`; folded arithmetic; a config that is not a literal (refused with a
plain reason); a syntax error; preview and export give the same answer. All
existing parser tests still pass or are moved with the same cases.

### Done when

- [ ] Text in a template literal, string, comment or JSX is never read as the config or the default export
- [ ] Every caller uses the one parse; the regular expressions are gone
- [ ] The sweep shows no changed length and no new refusal, or Hasan has seen the list
- [ ] Preview and export agree

## Item 4. Something on screen during the update install

### What happens today

"Restart & install" shuts the app down and calls
`autoUpdater.quitAndInstall(true, true)` (`src/main/services/updater/updater-service.ts:296`):
silent install, start after. Nothing shows until the new app opens: 8 min 37 s
on the slow Vagon box, about 2.5 min on Hasan's PC (W9). The confirm dialog says
"It takes a few minutes, and you won't see anything on screen until then."
(`src/renderer/components/UpdateInstallConfirm.tsx:103`).

The installer is electron-builder's assisted NSIS (`oneClick: false`,
`electron-builder.yml:384`). In it, the app is started after install only when
the install was silent (`installSection.nsh` in app-builder-lib's templates:
"for assisted installer run only if silent"). A non-silent update would show
the installer's progress page and then a Finish page that waits for a click.

### Design

- **Text (ships):** "VidTSX Studio closes while the update installs and opens
  again by itself. This takes a few minutes, up to 10 on a slower computer."
- **Notification (ships):** just before quitting, a Windows notification:
  "Updating VidTSX Studio. It opens again by itself when done." It stays in the
  notification centre. Use Electron's `Notification` from main.
- **Installer progress window (spike, his answer 5):** call
  `quitAndInstall(false, true)` and add to `resources/installer.nsh`: when
  `${isUpdated}`, skip the Finish page and start the app at the end of the
  install (`customInstall` plus a finish page that aborts when updated). Check
  that the install-mode page is skipped for an existing install
  (`multiUserUi.nsh`) and that Cancel cannot leave a half install. It needs a
  real update 1.6.2 to a test 1.6.3 on Vagon, with the local feed from
  `.vidtsx-temp/release-1.6.1/update-kit/`. If any of this is unclear, ship
  text and notification only.
- Remember: the running app decides silent or not, and the new version's
  installer runs. So none of this shows during 1.6.1 to 1.6.2.

### Done when

- [ ] The confirm dialog gives the honest time
- [ ] A notification shows when the app closes for an update
- [ ] Spike: either it passed on Vagon (progress window, app reopens without a click) or it is out and Hasan knows

## Item 5. Plain-wording P2: error messages users see

### What happens today

`docs/plain-wording/PLAN.md` phase P2. P0 and P1 shipped in 1.6.1. P2 is not
built. Counted on 0200ccd1 (simple text search): `err.message`, `error.message`
or `errorMessage(` in 327 places in 82 files under `src/main/ipc`; 146 places
in `src/renderer` and `src/features` show `.message`. Many IPC files carry their
own `errorMessage` helper (for example `ai-runtime-handlers.ts:26`,
`library-handlers.ts:30`). `src/shared/errors/` does not exist yet.

The Export dialog's older texts: em dashes at
`src/features/studio/components/ExportDialog.tsx:198,200,257,264`, two in
`ExportOutputSection.tsx`, and "Needs the GPU encoder download" plus em dashes in
`src/shared/studio/export-engines.ts:46,54` (the engine descriptions the dialog
shows).

### Design (P2 core, recommended)

Follow the P2 section of the plain-wording plan. In 1.6.2:

1. `UserError`, `toUserMessage(err, fallback)`, `failWith(log, err, fallback)`
   in `src/shared/errors/`, with tests. Existing classes that carry user text
   extend `UserError` after each message is read.
2. Convert, worst first: Studio import and export; render queue and bundler;
   updates. Items 1 and 2's new messages are `UserError`s.
3. The renderer places in those same areas, including Electron's
   "Error invoking remote method" wrapper.
4. "Copy details" on error boxes (decision D1) where those areas show errors.
5. The guard test: fails on a new `err.message` returned from `src/main/ipc`,
   with a baseline that may only shrink.
6. The Export dialog texts above: no em dashes, "graphics card (faster export)"
   for "GPU encoder", "preview copy" for proxy (UI_SPEC table).

Next release (P2b): image, video and Python engines; transcription; downloads;
AI providers; packages and library; the rest.

### Must not break (from the plain-wording plan)

Code that reads error text (`flow-render.ts` "cancel", `download-engine.ts`
"HTTP 5", the bundler, `finishing.ts`, the offthread retry): convert only at the
last step before the screen. Agents keep the technical error. Outside access
texts and status codes stay. Stored values stay.

### Tests

Each converted area: one known failure (its plain text) and one unknown failure
(the fallback, full error in the log). The guard test. The ui-wording baseline
goes down.

### Done when

- [ ] The helpers exist and are tested
- [ ] Studio import and export, the queue and updates show no raw error
- [ ] Error boxes in those areas have "Copy details"
- [ ] A new raw `err.message` from `src/main/ipc` fails the check
- [ ] The Export dialog has no em dash and no "GPU encoder"

## Step 9. Notes and version

- `docs/release-notes/1.6.2.md`, modelled on 1.6.1's. Say plainly:
  - a Studio export waiting during the update **to** 1.6.2 still fails once (new
    plain message: export again); from 1.6.2 on, waiting exports survive updates;
  - the install of 1.6.2 itself still shows nothing; later updates show a
    notification (and a window, if the spike shipped);
  - unsaved edits are kept under Versions when another program changes a project;
  - done projects, playhead, clearer error messages.
- Correct what W8 and W9 found in the 1.6.1 notes, if still relevant: renders
  finished in the last 7 days are listed on the Queue screen.
- Set `package.json` to 1.6.2 (the only version number to change).
- Known-issues link as a full GitHub URL.

## Step 10. Full check

`pnpm run check` from PowerShell on the final commit. Read the
`pnpm-worktree-junction-trap` memory first. App tests run with
`VIDTSX_QUIET_WINDOWS=1`. No allowlist addition without Hasan. The check
retries failed unit tests; also run once without retries to catch flakes (W7
found one that way).

## Step 11. Hasan's own pass

- [ ] Queue an export with the queue paused, restart the app: it still runs
- [ ] Change an open project from Claude Code while editing: the toast, Versions
- [ ] Scroll a project with many tracks, drag the playhead from the ruler and from the line, click empty space
- [ ] Mark projects done, hide done, restart: still hidden
- [ ] Export a project with code shots (`first-ai-agent-full-video`)
- [ ] Force one error in Studio import and in export: plain text and "Copy details"

## Step 12. Push, tag, CI

On his `go`:

1. Push `main`; check `origin/main` is the commit to tag.
2. Tag `v1.6.2`, push the tag. `.github/workflows/release.yml` builds a **draft**.
3. **CI makes two drafts**, the blockmap alone in the second. Upload it to the
   real draft by release id, delete the empty one.
4. The draft holds the `.exe`, `.exe.blockmap` and `latest.yml`; size and sha512
   in `latest.yml` match the `.exe`.

If CI fails, fix on main and move the tag only with his word.

## Step 13. Test the packaged draft

- [ ] Unpack with 7-Zip, own profile, on a **hidden desktop** (quiet windows do
      not work packaged). Never install over Hasan's copy.
- [ ] Says 1.6.2; one Motion render and one Studio export finish.
- [ ] The export entry is under the profile's userData, not the program folder.
- [ ] Program folder swap with a paused export: it finishes (item 1).
- [ ] **Update from 1.6.1 on Vagon, by Hasan only** (he starts the box). Use
      `.vidtsx-temp/release-1.6.1/update-kit/UPDATE-TEST.md`: settings, key,
      project, waiting jobs. Expected: everything kept; a Studio export waiting
      in 1.6.1 fails once with the **new** plain message and no Retry. Allow
      25 to 40 min for the slow disk.
- [ ] If the item 4 spike is in: update 1.6.2 to a test 1.6.3 on the same box.

## Step 14. Publish as Latest

On his `latest`:

1. Publish the draft as Latest. Body = the notes minus the first heading, **with
   wrapped lines joined**: GitHub turns each line break into `<br>`.
2. `/releases/latest` is v1.6.2 and `latest/download/latest.yml` says 1.6.2,
   both without signing in. The public installer matches size and sha512.
3. An installed 1.6.1 is offered 1.6.2.
4. GlitchTip the same day and the day after.
5. Update STATUS.md, this plan, and the plain-wording plan's status line.

There is no way back for people who have updated. A bad 1.6.2 is fixed by a 1.6.3.

## Not in 1.6.2

- P2b (the error areas after Studio, queue and updates), P3 to P6.
- rewriteFontUrls on shown text (item 3).
- Export folder and export speed (`docs/studio/EXPORT_FOLDER_AND_SPEED_PLAN.md`).
- Audio Studio, the Speak tab (1.7). Port to tar 8 (T75).
- From the 1.6.1 run, still open: no early warning for a builder shot with a
  missing file, or for refused transitions, filters and caption templates; a
  card keeps its warning after a hand repair until reopened; the Motion screen's
  title still says "TSX Creator" (`MotionScreen.tsx:320`); README.md:12 links to
  "What's new in 1.5"; Home still announces 1.1.1 from the old online feed;
  `studio-export.spec.ts` is skipped on a PC without the graphics card ffmpeg.
  The two text ones are minutes each and could ride along if Hasan wants.
