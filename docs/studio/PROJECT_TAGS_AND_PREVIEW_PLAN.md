# Studio: project tags and search, finer preview speed, hide feedback

Status: plan written 2026-12-13 from Hasan's decisions of the same day. All three were built 2026-12-13 on the branch `studio-tags-and-preview`, which waits for his go to merge. No release is chosen yet.

Where the build differs from the plan:

- Setting tags lives in `project-writer.ts` (`setTags`), not in `project-store.ts`. A closed editor's last save can still be on its way to disk; the writer puts the tags into that save, so neither one undoes the other.
- Scale check: `listProjects` with 300 projects of 150 KB took 175 to 210 ms, and 85 to 105 ms when asked from the app (about 1.2 s the first time, right after the files were written). Under the 300 ms line, so the files are still read one after another and the cards ask for their cache size as before.
- While the picture of a finished drawing is being taken, its marks are painted even when feedback is hidden, so the kept picture always has them.

Three small Studio updates, independent of each other:

1. Tags, search and filters on the project screen.
2. Preview speed in 0.05 steps between 1× and 2×.
3. A switch that hides feedback over the preview picture.

## What the user gets

1. On the Studio project screen, each project can carry tags. A bar above the grid searches by name and tag, and filters by tag, brand, preset and format. The grid can be sorted.
2. In the Studio preview, the speed button opens a small panel: a slider from 1.00× to 2.00× in 0.05 steps, with quick picks for the common speeds.
3. In the Studio preview, a button beside the transport hides the feedback notes and drawings over the picture, so a video can be watched clean.

## Decisions taken (Hasan, 2026-12-13)

| Decision | Choice |
|---|---|
| Filters beside tags | Brand and preset (the editing preset). Anything else, such as a product, is a tag. |
| Kind of tags | Free-form text. No colours. |
| Which player gets the finer speed | The Studio preview only. The composition player keeps its menu. |
| Speeds under 1× | Quick picks only (0.5 and 0.75). No 0.05 steps under 1×. |

Choices made in this plan that Hasan has not ruled on (change them freely):

| Choice | Reason |
|---|---|
| Tags are stored in `project.json` | The folder is the truth for a project. Tags then travel with the folder and with an exported `.vidtsx` package, and need no database. |
| Tags are edited in two places: the project card and Project Settings | The card is where projects are organised. Settings is where the rest of a project's details are. |
| Several picked tags mean "has all of them" | Narrowing is what a filter is for when there are hundreds of projects. |
| The speed and the hide-feedback choice are remembered on this machine | Same as pane sizes: `localStorage`, not the project file and not the settings store. |
| Hiding feedback leaves the ruler pins and the Feedback tab alone | The request is a clean picture. The pins do not cover the picture. |
| Build order: 3, then 2, then 1 | Smallest first. Feature 1 is the only one that touches the main process. |

## Feature 1: project tags, search and filters

### How it is today

- `ProjectBrowser.tsx` shows a grid of `ProjectCard`, sorted by last change in `listProjects` (`src/main/services/studio/project-store.ts`). There is no search.
- The list item type `StudioProjectSummary` (`src/shared/ipc/types/studio.ts`) carries the brand id, but not the preset.
- `migrateProject` rebuilds the project document field by field. A field it does not name is dropped on load. A new field must be added there or it is lost.
- `listProjects` reads and parses every `project.json` in full, one after another.

### Data

- `StudioProject` gains `tags?: string[]` at the top level (`src/shared/types/studio.ts`). The schema version does not change: the field is optional and an old file loads as "no tags".
- One pure function, `normalizeTags(raw: unknown): string[]`, in `src/shared/studio/project-tags.ts`. It is the only place the rules live, and both the loader and the IPC handler call it:
  - keeps strings only, trims them, folds runs of spaces to one;
  - drops empty tags and tags that differ only by case from an earlier one (the first spelling wins);
  - cuts a tag at 40 characters and the list at 20 tags.
- `migrateProject` calls it and writes `tags` only when the list is not empty.
- `StudioProjectSummary` gains `tags: string[]` and `presetId?: string`. `toSummary` fills them. The Home screen uses the same type and needs no change.

### Editing tags

- **On the card** (project closed). One new IPC channel, `STUDIO_PROJECT_TAGS_SET` (`studio:project:tags:set`), request `{ id, tags }`.
  - The handler checks the id like the other project handlers and checks that `tags` is an array within the size limits before normalising. Bad input returns a typed error and nothing is saved.
  - It loads the project, sets the tags and writes with the same atomic write as a save. `updatedAt` is not changed, so tagging does not reorder the grid.
  - The browser is never on screen while the editor has a project open, so this write cannot race the editor's save.
- **In Project Settings** (project open). A tags field in `ProjectSettingsDialog.tsx`. The tags are part of the document, so they save with the project like its name.
- **The control** is one shared component, `TagEditor.tsx`: chips with a remove button each, and a text box that adds a tag on Enter or comma and suggests tags already used by other projects. It has a label, works by keyboard alone (Backspace on an empty box removes the last tag), and each remove button has a name a screen reader can say.
- On the card, tags show as a row of small chips under the meta line, cut to one line with a "+3" count. An "Edit tags" action in the card's hover actions opens the editor in a small popover.

### Finding projects

- A new bar under the header, `ProjectFilterBar.tsx`:
  - search box (matches the name and the tags, case ignored, every typed word must match);
  - tag filter: a dropdown of all tags in use with a count each, several can be picked;
  - Brand dropdown (names from `useBrandList`), with "No brand";
  - Preset dropdown (names from the preset list the New Project dialog already reads), with "No preset";
  - format: landscape, portrait, square, from width and height;
  - sort: last changed (default), name, created.
- The rules are a pure service, `src/features/studio/services/project-filter.ts`: `filterProjects(projects, query)`, `sortProjects(projects, sort)` and `collectTags(projects)`. No React in it.
- State lives in a hook, `useProjectFilter.ts`. The search text, filters and sort are kept for the session, so they survive a visit to the editor (the browser remounts around it).
- A brand or preset that a project names but the library no longer has is listed under its id, so those projects can still be found.

### Screen states

- Loading, empty ("No projects yet") and error: as today.
- New: "No projects match" with a "Clear filters" button, when there are projects but the filters hide them all.
- A failed tag save shows a plain message on the screen's error banner and the card goes back to its old tags. The detail is logged in main.

### Scale

Before building the bar, seed 300 projects of realistic size and time `listProjects`.

- Under about 300 ms: leave it.
- Slower: read the files in parallel batches of 16.
- Still slow: only then consider a small summary cache per project, keyed on the file's size and change time. This is not planned.

Filtering 300 summaries in the renderer is instant and needs no index. If the grid itself is slow to paint with hundreds of cards (each card asks for its cache size and poster), make the card's cache-size request wait until the card is on screen.

### Files

| File | Change |
|---|---|
| `src/shared/types/studio.ts` | `tags?: string[]` on `StudioProject` |
| `src/shared/studio/project-tags.ts` (new) | `normalizeTags` and the limits |
| `src/shared/ipc/channels.ts`, `src/shared/ipc/types/studio.ts` | the new channel, its types, `tags` and `presetId` on the summary |
| `src/main/services/studio/project-store.ts` | `migrateProject`, `toSummary`, `setProjectTags` |
| `src/main/ipc/` (the Studio project handlers), `src/main/ipc/registrations/studio.ts`, `src/preload/api/studio.ts` | handler, registration, `window.api.studioProjectTagsSet` |
| `src/features/studio/services/project-filter.ts` (new) | filter, sort, collect tags |
| `src/features/studio/hooks/useProjectFilter.ts` (new) | filter state |
| `src/features/studio/hooks/useStudioProjects.ts` | `setTags` |
| `src/features/studio/components/ProjectFilterBar.tsx`, `TagEditor.tsx` (new) | the bar and the tag control |
| `ProjectBrowser.tsx`, `ProjectCard.tsx`, `ProjectSettingsDialog.tsx` | wire them in |

`ProjectCard.tsx` holds the cache row too. If the tag row pushes it past its one job, the cache row moves to its own file.

### Tests

- `project-tags.test.ts`: trims, drops duplicates by case, cuts at the limits, returns an empty list for anything that is not an array.
- `project-store` tests: tags survive load and save; a file with bad tags loads with clean ones; `setProjectTags` does not change `updatedAt`.
- Handler test: a good request saves; a request whose `tags` is not an array, or is too large, returns an error and writes nothing; an unknown id returns "not found".
- `project-filter.test.ts`: each filter alone, filters together, several tags, a missing brand, each sort, no match.
- Screen test: loading, empty, error and "No projects match" are each forced.
- Package round trip: an exported and imported project keeps its tags.

## Feature 2: finer preview speed

### How it is today

`EditorShell.tsx` holds the rate (`PLAYBACK_RATES = [0.5, 1, 1.5, 2]`) and a cycle function. The button in `PreviewPanel.tsx` steps through the list on click. The rate is for watching only: the document and the export never see it, and an audition pins the player to 1×.

### Design

- The button keeps showing the speed, always with two decimals from 1× up (`1.15×`). A click opens a small panel above it:
  - a slider from 1.00 to 2.00, step 0.05, with a label and the value read out;
  - a minus and a plus button at its ends;
  - quick picks: 0.5, 0.75, 1, 1.25, 1.5, 2.
- Keyboard: the slider takes the arrow keys. Two new shortcuts, `Shift+,` (slower) and `Shift+.` (faster), step by 0.05 between 1× and 2×. Neither key is used in `useTimelineShortcuts.ts` today. The panel closes on Escape and on a click outside.
- A quick pick under 1× is a state of its own: from 0.5 or 0.75, "faster" goes to the next quick pick, then to 1×, then on in 0.05 steps.
- The step maths is a pure service, `src/features/studio/services/preview-speed.ts`: `stepSpeed(current, direction)`, `clampSpeed(value)`, `formatSpeed(value)`. It counts in whole twentieths so a speed is never 1.1500000001.
- The state moves out of `EditorShell.tsx` into `usePreviewSpeed.ts`, which also reads and writes the remembered speed (`studio.preview.speed` in `localStorage`; a missing or bad value means 1×).
- The panel is its own component, `PreviewSpeedControl.tsx`. `PreviewPanel` swaps `onCycleRate` for `onSetRate`.
- Unchanged: monitoring only, the pin to 1× while auditioning (the button is disabled and says why), and sound keeps its pitch (the browser's default for sped-up media).

### Tests

- `preview-speed.test.ts`: stepping up and down, the stops at 1× and 2×, the walk through the quick picks under 1×, clamping a bad stored value, formatting.
- Hook test: a stored speed is restored; a stored value of `abc` or `9` gives 1×.
- A check in the running app that 1.15× plays with sound in step.

## Feature 3: hide feedback in the preview

### How it is today

`FeedbackOverlay.tsx` sits over the picture. While the video plays it names the notes in view in the top left corner. While paused on a drawing's frame it paints the drawing. It also owns the box that pictures of the frame are measured from, so it must stay mounted.

### Design

- A toggle button in the transport row of `PreviewPanel.tsx`, beside the "Filters in preview" button, shown only when the `studio-feedback` flag is on. It is a pressed/not-pressed button with a name: "Feedback in preview: on" and "Feedback in preview: off".
- `FeedbackOverlay` gains a `hidden` prop. When set, it paints no notes and no saved drawings. It stays mounted and keeps its box.
- Drawing always shows. Starting a drawing while feedback is hidden turns the switch back on, so nobody draws without seeing the ink.
- Not changed: the pins on the time ruler, the Feedback tab, the feedback data, and what Claude Code and the Studio assistant read. The export never had feedback in it.
- The choice lives in a small hook, `useFeedbackVisibility.ts`, remembered in `localStorage` (`studio.preview.feedback`). A missing or bad value means "shown".

### Tests

- Overlay test: with `hidden`, no note labels and no strokes are painted; with a drawing in progress they are painted whatever `hidden` says.
- Hook test: the choice is restored; starting a drawing turns it on; a bad stored value means "shown".

## Order of work

1. Feature 3 (renderer only, three files).
2. Feature 2 (renderer only, four files).
3. Feature 1: data and main process first (tags, channel, summary, tests), then the filter service, then the bar and the tag control, then the scale check.

Each step ends with `pnpm run check`. App checks run with `VIDTSX_QUIET_WINDOWS=1`.

## Not in this plan

- Folders or collections of projects.
- Coloured tags, renaming a tag across all projects, a tag manager screen.
- Finer speed in the composition player.
- Search inside a project's script or transcripts.
