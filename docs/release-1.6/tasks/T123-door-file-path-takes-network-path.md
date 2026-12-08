# T123: The door's "filePath" takes a network (UNC) path

Milestone: M5 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20. POST /v1/renders (and the MCP submit tool) take `filePath` as any absolute path ending in .tsx (`submit-check.ts`, `composition-file.ts`). `\\server\share\x.tsx` passes, and `readCompositionFile` calls `fs.stat` on it, so the box opens an SMB connection to a host the caller names (Windows offers the signed-in user's NTLM hash to it). If the share answers, the job bundles TSX nobody on the box wrote, whose imports are never checked (the source checks of T30 apply only to `source`), so it can read any file on the box the same way as T122. PLAN step 5 says "a TSX file path on the box".

## What a fix must achieve
`filePath` must name a file on a local drive of this computer: UNC paths (`\\host\...`, `//host/...`), device paths (`\\?\UNC\...`, `\\.\...`) and anything that resolves to a network location are refused with a plain 400 naming the field, before any file system call. Same for the MCP tool (shared code).

## Done when
- [x] A network path is refused with a plain message and no file system call; a normal local path still works.
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "refuses a network path without touching the network" (`src/main/services/door/submit-reach.test.ts`) is removed, and the test passes.

## Done (worker 47, 2026-12-08)
- `door/local-path.ts` `isLocalDrivePath`: from the text alone, a Windows `filePath` must start with a drive letter and a slash; any two leading slashes (UNC, `\?\`, `\.\`, mixed) are refused; relative and drive-relative forms too. `checkDoorSubmit` (shared by HTTP and MCP) answers 400 on `filePath` before any file call. Mapped drive letters and links the box's own user made stay allowed (the caller cannot create them; DECISIONS).
