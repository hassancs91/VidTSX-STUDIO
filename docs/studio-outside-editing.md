# Editing a Studio project from outside the app

For a Claude Code session (or any other tool) that builds and edits a VidTSX
Studio project by writing its files, while the project is open in the Studio
for preview and feedback. Nothing is rendered: the Studio's preview plays the
project files as they are.

## The loop

1. You write files in the project folder.
2. The open Studio notices within about two seconds, loads the project again
   and shows "Project changed outside the Studio. Loaded it again."
3. The person watches the preview and leaves notes and drawings (Feedback tab,
   or **Note** / **Draw** above the preview; keys N and D).
4. You read the feedback, change the files, and answer each item.
5. The Studio shows your answers the next time its window gets the focus.

## The project folder

One project is one folder under the Studio's projects root (Settings shows the
root; the default is `projects` in the app's data folder).

| Path | What it is |
|------|------------|
| `project.json` | The whole project: settings, assets, timeline, shot registry |
| `shots/<shotId>/vN.tsx` | One file per version of a TSX shot. Versions are only ever added |
| `feedback/feedback.json` | The feedback items |
| `feedback/<id>.png` | The frame with the drawing on it, one per drawing |
| `cache/`, `snapshots/`, `renders/` | The Studio's own. Leave them alone |

## Rules for writing `project.json`

- **Read it fresh, change it, write it back in one step.** Read the file just
  before you write; never write from a copy you read minutes ago, or you undo
  what the person did in the Studio meanwhile.
- **Write to a temp file in the same folder, then rename it over
  `project.json`.** The Studio never sees a half-written file that way.
- **Keep it valid JSON with the same shape.** A file the Studio cannot read is
  left untouched and the person sees an error until it is fixed; the Studio
  keeps showing the last good state and will not save over your file.
- **Outside wins.** If the person edits in the Studio at the same moment as
  your write, the Studio drops its own unsaved edit and loads yours. Avoid
  writing while they are mid-edit; batching your changes into one write helps.
- Do not change `schemaVersion`, `id` or `createdAt`.

## Adding or changing a TSX shot

A shot file must have both exports:

```tsx
import { AbsoluteFill, useCurrentFrame } from 'remotion';

export const compositionConfig = {
  id: 'Hello',
  durationInFrames: 90,
  fps: 30,
  width: 1920,
  height: 1080,
};

const Hello: React.FC = () => {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ backgroundColor: '#1e90ff' }}>{frame}</AbsoluteFill>;
};

export default Hello;
```

Without `export default` the preview shows an error card ("UserComponent is
not defined") in place of the shot.

**New shot:** write `shots/<shotId>/v1.tsx`, then in `project.json` add the
registry entry and a clip on a video track:

```json
{ "id": "hello", "name": "Hello card", "kind": "cutaway", "createdAt": "<ISO time>",
  "activeVersion": 1, "status": "ready",
  "config": { "durationInFrames": 90, "fps": 30, "width": 1920, "height": 1080 } }
```

```json
{ "id": "clip_hello", "kind": "tsx", "timelineStart": 10, "duration": 3,
  "tsx": { "shotId": "hello", "mode": "cutaway" } }
```

`timelineStart` and `duration` are seconds. Clip ids must be unique in the
project.

**New version of a shot:** write the next `vN.tsx` (never rewrite an existing
version: the open Studio only looks again when `project.json` changes, and
the older versions are the shot's history), then set the shot's
`activeVersion` to N in `project.json`. The preview switches by itself.

## Reading and answering feedback

```bash
node scripts/studio-feedback.mjs <project-folder>            # open items
node scripts/studio-feedback.mjs <project-folder> --all      # open and done
node scripts/studio-feedback.mjs <project-folder> --json     # as JSON
node scripts/studio-feedback.mjs <project-folder> --done 3 --reply "Moved the logo up"
node scripts/studio-feedback.mjs <project-folder> --reopen 3
```

Each item gives the time on the project timeline, the text, the picture of the
frame with the drawing on it, and for each clip that was under the playhead
the shot file (the version that was showing, and the active one if it has
moved on) or the media file with the time inside it.

- **Look at the picture before acting** on an item that has one. The text is
  often just "this" or "here".
- Times are seconds on the project timeline; `frame` is the same moment at the
  project's frame rate. Drawing points in the JSON are fractions of the frame,
  0 to 1, from the top-left corner.
- An item with `end` is about the whole range from `time` to `end`.
- **Feedback follows the video.** When a cut, an insert or a move shifts the
  clip an item was made on, the open Studio moves the item's `time` and `end`
  with it (it reads them again from `anchors` and `endAnchors`), also after
  you change `project.json`. `cutOut: true` means the moment itself is no
  longer on the timeline: `time` is then the place of the cut, and the anchors
  still name the moment inside the file.
- `card` on an open item: the Studio's assistant answered it with a change
  that waits in a review card. It closes when the person applies the card.
  Leave such an item alone unless you are asked to do it yourself.
- `cardRejected: true` on an open item: the person rejected that review card.
  Nothing changed, and the `reply` is what was proposed, not what was done.
- **Answer every item you act on** with `--done` and a one-line reply saying
  what you changed. The reply says only WHAT changed ("Moved the logo up"),
  never the state ("done", "waiting"): the Studio shows the state itself. If
  you did not do what was asked, say why in the reply.
- If you write `feedback.json` yourself, change only `status`, `reply` and
  `updatedAt` of the item (and remove `card` and `cardRejected` when you answer it), and use the same temp-file-then-rename write.
  Never delete items or pictures: the person does that in the Studio.

## The Studio's own assistant

The assistant in the Studio reads the same file through these tools:
`list_feedback`, `view_feedback` (the item, the clips under it, the drawing in
project pixels and the frame picture), `edit_tsx_shot` (a new version of an
existing shot from an instruction), `view_frames` (pictures of the footage or
of the timeline with their times, so it can cut by what is on screen; where a
shot, captions or a filter is on screen the timeline picture is drawn as the
viewer sees it, through the export path) and
`answer_feedback`. "Cut this" over a range of footage becomes `propose_cuts`
with `exact: true`: the seconds as given, no transcript needed, waiting in the
review card. An item answered that way stays open until the card is applied;
a rejected card leaves it open and marks it `cardRejected`. It is told how many
items are open at the start of each turn and acts on them when asked ("apply
my feedback"). Its answers and yours land in the same `status` and `reply`
fields.

## A rendered video file

To leave feedback on a finished mp4, import it into a project and put it on
the timeline. Feedback then works as on anything else: each item names the
file and the time inside it. For a render of the same project the times are
the project's own, so feedback on the live preview says the same thing.

## What is not there yet

- Feedback keeps the timeline time it was made at. After a cut or an insert
  before it, an open item points at the old time; go by its clip and the time
  (or shot frame) inside it, which stay right.
- The Feedback tab is a dev-preview feature (flag `studio-feedback`): on in a
  dev build, hidden in a released build until the flag is turned on.
- There is no screen that opens a video file for review without a project.
