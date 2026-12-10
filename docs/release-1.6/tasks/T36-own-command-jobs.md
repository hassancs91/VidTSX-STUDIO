# T36: Run a project's own render command as a job

Milestone: M6 · Type: build · Depends on: T35

## What to build
For a project with its own Remotion version and packages, a caller submits a folder and a command, for example `node scripts/render-all.mjs --scale=1 E01Short`. The box queues it as a heavy job and runs it in that folder at low priority, with the core limit applied to everything the command starts. It keeps the log and reports the output file, its size and the time taken. The feature is off by default, with its own setting and a list of allowed folders that starts empty. This task runs commands already on the approved list; T37 adds the approval. Plan step 6, decision D3.

## Blocks
Secure defaults, Path & upload safety

## Done when
- [x] With the setting off, a command submit gets 403
- [x] (Secure defaults) With a setting missing, the app takes the safe path: debug mode off, new things private, access refused.
- [x] A folder that is not on the list, or a path that climbs out of a listed folder with `..`, gets 403 and nothing runs
- [x] An approved command runs in its folder, appears on the Queue screen with its command line, and obeys the heavy limit
- [x] The command is started without a shell: `&&`, `|`, `;` and backticks in the arguments reach the program as plain text
- [x] The command and every process it starts run at low priority and inside the core limit
- [x] Cancel ends the whole process tree
- [x] On success the job reports the output file, its size and the time taken; on failure it returns the exit code and the last 50 lines of the log
- [x] The full log is kept beside the box's job data and can be opened from the row

## How to test
- Code tests: folder matching (case, trailing slash, `..`, junctions), argument splitting with no shell, the tree kill, the success and failure reports.
- App test: with a fixture folder that holds a small Remotion project, run its render script through the box beside an in-app render.
- Seed the approved list directly for this task; the approval screen is T37.

## Needs from you
None
