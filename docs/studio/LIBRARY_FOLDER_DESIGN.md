# Library folder setting: design

> Status: approved and built on 2026-12-13 (branch `library-folder-setting`).
> Extends section L1 of ASSET_LIBRARY_DESIGN.md, which promised this setting.
> Code facts were read on `main` at db0f7402.

## 1. What is there today

- `libraryRootGet` and `libraryRootSet` exist in the preload. No screen calls them.
- `handleLibraryRootSet` takes an existing folder and changes the setting at once. It copies nothing.
- `ensureLibraryRoot()` creates the folder whenever it is missing. Several other writers do the same
  through a recursive `mkdir`: the index, brands, presets, built-in presets, search vectors, filing,
  and `file:create-folder`. Fixing only `ensureLibraryRoot()` would not be enough.
- The Assets screen asks for the folder once, when it mounts, and stays mounted.
- Long jobs (generate, describe, capture, renders) read the folder at their start and write at their end.
- Projects store the full path of a library file. When that path is gone, opening the project finds the
  file in the current library by content (`findLibraryFileByHash`).

## 2. Decisions

| # | Decision | Why |
|---|---|---|
| D1 | The switch takes effect through a restart of the Studio. | Screens, search, the agent's tools and running jobs all hold the old path. A restart is the one point where nothing does. |
| D2 | Files are copied to a temporary folder beside the chosen one, then that folder is renamed into place. | The chosen folder is either untouched or complete, never half filled. |
| D3 | Copying needs a chosen folder that is new or empty. Two libraries are never merged. | With nothing in it, nothing can be overwritten. |
| D4 | The old folder is never changed or deleted by the copy. | It stays as the backup, and older projects still point at it. |
| D5 | A missing chosen folder is an error state, never a reason to create one or to use C:. | A new empty library would hide the real one. |

## 3. Choosing a folder

Settings > General gets a "Library folder" row: the current folder, then **Change**, **Open folder** and
**Use default** (shown only when another folder is in use).

**Change** opens a dialog with a path box and **Browse**. The main process checks the path and the dialog
shows one of these:

| The chosen folder | What the dialog offers |
|---|---|
| Does not exist | **Create folder**, then as for an empty folder |
| Is empty | **Copy my library here** (recommended), or **Start with an empty library** |
| Already has a library | **Use this library**. No copy. |
| Has other files, no library | **Use this folder as it is**. Its files will appear in Assets. No copy. |
| Is the current folder, inside it, or around it | Refused, with the reason |
| Is a drive itself (`D:\`) | Refused: choose a folder on the drive |
| Cannot be written to, or lacks space for the copy | Refused, with the reason |

"Already has a library" means `.vidtsx/index.json`, `brands/`, `presets/` or `packs/` is there. Paths are
compared after links are resolved. Write access is tested by creating and removing one small file.

Text before the copy:

> Your library will be copied to D:\VidTSX-Library. 412 files, 3.1 GB.
> The old folder stays as it is. Keep it until you have checked the new one.

Text for a switch without a copy:

> The Studio will use the files in this folder. Files in the old folder stay there and won't show in Assets.

**Use default** goes through the same check and dialog, with the default folder as the choice. It normally
still holds the old library, so the text adds: "Files you added since the switch are not in it."

## 4. Copying the library

1. **Check.** List every file, dot folders included (`.vidtsx/index.json`, its backup, search vectors, the
   preset list). Check free space with a 5% margin. Links to other folders are not followed; their number is shown.
2. **Copy** into `<chosen folder>.vidtsx-copy` beside it, one file at a time, with Windows' own file copy.
   It keeps the exact modified date. The index compares that date, and writing it back by hand does not
   match (measured on this PC: 5 of 200 files, against 200 of 200). A mismatch would make the Studio
   measure every file again.
3. **Verify** each file: size, date and full SHA-256 against the original. A journal beside the copy
   records each verified file.
4. **Ask to restart.** The dialog names any running work, with the same check as "Restart & install".
   The normal quit saves the open project first.
5. **Finish at the next start**, before anything reads the library:
   a. compare the old folder with the journal again, and copy and verify what changed, was added or was removed;
   b. remove the chosen folder only if it is empty (`rmdir` fails on anything else), then rename the copy into place;
   c. save the setting.

The Studio stays usable during step 2. Work done meanwhile is picked up by step 5a.

**When something goes wrong.** The setting changes only in 5c, so every failure before it leaves the old
library in use.

| What happens | Result |
|---|---|
| Cancel, a full disk, an unplugged drive, a read error | Old library still in use. Settings shows "The copy stopped" with **Continue** and **Remove the unfinished copy** |
| The Studio or PC stops during the copy | Same. Continue skips files that were verified and have not changed |
| A file does not match its original | Copied once more, then the copy stops and names the file |
| Something appears in the chosen folder before 5b | Nothing is renamed. Old library in use, with the reason |
| Stops between 5b and 5c | The next start finds the copy's own id in the new folder and saves the setting |

**Remove the unfinished copy** deletes only a folder that carries this copy's id.

## 5. When the folder is missing

A folder set by the user is never created by any code path except **Create folder**.

- One check, `getLibraryRoot()` itself, returns the folder or throws `LibraryFolderMissingError`.
  `ensureLibraryRoot()` uses it and creates only the default folder.
- The low-level writers in section 1 also refuse when their library folder is missing, so a caller that
  forgot the check cannot create one.
- A scan that cannot read the folder fails. Today it reads as "every file was deleted".

The Studio opens, and shows:

> **Your library folder can't be found**
> D:\VidTSX-Library is not available. Connect the drive, then try again.
> **Try again** / **Choose another folder** / **Close**

After Close, projects still open. Assets shows the same message in place of the files, and generating,
brands and presets say why they can't run. A drive unplugged while the Studio runs leads to the same
message at the next use. **Try again** needs no restart, because the path is the same.

## 6. Code that uses the folder directly

| Place | Decision |
|---|---|
| `getAssetsDir()` in `paths.ts:30` | Stays: it is the default folder |
| `ensureAssetsDir()` in `paths.ts:161` | Removed: nothing calls it |
| `flow-service.ts:127` | Stays on the default: it moves old run folders from before the setting existed |
| `file-handlers.ts:353` | Already follows the setting; gets the missing-folder error |
| `file:create-folder`, write, import, move | Refuse a path inside a missing library folder |
| `library-migrate.ts:65` (startup) | Runs after step 5; skips a missing folder |
| `getLibraryRoot()` callers (brands, presets, search, packs, agent tools, project packages) | Follow the setting; `getLibraryRoot()` itself refuses a missing folder, so no caller can forget. `getInstalledPacksDir()` never throws, so built-in packs still work |
| `libraryRootSet` | Replaced by check, create, start copy, cancel, and switch calls, so no caller can skip the checks |

Projects need no change. They keep reading the old folder while it exists, and find the files in the new
library by content once it is gone.

## 7. Files

- `library-root-check.ts`: what a chosen folder is, and whether it can be used
- `library-copy.ts`: list, copy, verify, journal, continue
- `library-switch.ts`: the saved plan, and finishing it at startup
- `library-folder-handlers.ts`: IPC with input checks and plain messages
- `LibraryFolderRow.tsx`, `LibraryFolderDialog.tsx`, `LibraryMissingDialog.tsx`, and one hook

## 8. Tests

- Normal: copy and switch, with the index, descriptions, brands, presets and packs intact, and no file
  measured again by the next scan
- Failures: missing folder, no write access, no space, a folder with a library, a folder with other files,
  nested folders, a copy stopped halfway then continued, a changed byte, a stop between 5b and 5c
- Missing folder: every writer in section 1 refuses, and nothing appears on disk
- Old folder: the same list of files, sizes, dates and hashes before and after
- Screens: each state in sections 3 and 5, by keyboard, with the accessibility scan
- The real app, quiet, with `--user-data-dir` and test libraries under `D:\Scratch`. The project folder is
  set to `D:\Scratch` first, because a new profile otherwise defaults to `Videos\VidTSX Studio`.
