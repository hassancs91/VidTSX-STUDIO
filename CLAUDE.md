# CLAUDE.md — Instructions for Claude Code

> **Read PLAN.md first.** It contains the architecture, the folder layout and the settled decisions.
> **Read UI_SPEC.md** before building any UI component. It defines every color, spacing value, and layout.
> **Read `internal/STATUS.md`** (when the folder is there) to know what has been completed and what to work on next.
> **This repo is public.** Read "Public and private files" below before you write any plan, log or note.

## Project context

This is VidTSX Studio, an Electron desktop app for rendering TSX video compositions using Remotion. The codebase follows a strict modular architecture. Every decision should favor modularity and maintainability over cleverness.

**We are developing on Windows.** All paths, commands, and file operations must work on Windows. Use `path.join()` for file paths, forward slashes in imports, and test with PowerShell commands. Do not assume macOS/Linux behavior.

## Public and private files

Everything tracked here is public on GitHub. Plans, status and work logs live in a separate private
repo, cloned into the git-ignored `internal/` folder of the main checkout. A git worktree does not
have that folder: use the one in the main checkout. If it is missing, ask before you write a plan or log.

| Goes in `internal/` (private) | Goes in this repo (public) |
|---|---|
| `STATUS.md`, release plans and tasks, session logs, handoffs | Code, tests, scripts |
| Research, mockups, test records, launch checklists | User guides, package specs, release notes |
| Ideas and plans for features that are not built | Design docs for features that are built (`docs/`, `docs/studio/`) |

- Commit `internal/` on its own; it has its own git history and remote.
- Public docs hold no machine paths, host names, account details, incident notes or session logs.
- A new public doc gets a line in `docs/README.md`.
- `scripts/check/public-files.test.ts` fails when a file lands in the wrong place.
- Old notes may say `Status.md` or `docs/<path>` for a file that is now `internal/STATUS.md` or `internal/<path>`.

## Critical rules

### Architecture rules (never break these)

1. **Feature modules are isolated.** A component in `src/features/workspace/` must NEVER import from `src/features/editor/`. If two features need to share code, it goes in `src/shared/`.

2. **IPC is the only bridge.** Renderer process code must NEVER use `require('electron')` or Node.js APIs directly. All Node.js operations go through typed IPC channels defined in `src/shared/ipc/`.

3. **Services hold business logic.** React components call hooks. Hooks call services. Services do the work. Components never contain business logic, file I/O, or API calls.

4. **One file, one export, ~300 lines max.** If a file grows past 300 lines, split it. Each file should have one primary export.

5. **Types live in `types.ts` inside each feature module** for feature-specific types, or in `src/shared/types/` for types used across features/processes.

### Code style rules

- Use TypeScript strict mode. No `any` types — use `unknown` and narrow.
- Functional React components only, with hooks.
- Named exports everywhere (no `export default` except for React lazy loading).
- Use `async/await`, never raw Promises with `.then()`.
- Error handling: every IPC handler wraps its body in try/catch and returns typed errors.
- File naming: `kebab-case.ts` for everything. React components are `PascalCase.tsx`.
- Imports: use path aliases (`@main/`, `@renderer/`, `@features/`, `@shared/`).

### Electron-specific rules

- **No `@electron/remote`.** It's deprecated and a security risk. Use IPC.
- **Preload script is the security boundary.** Only expose specific functions via `contextBridge`, never entire modules.
- **All file paths go through `src/main/utils/paths.ts`.** Never hardcode paths. Use `app.getPath()` for user data, temp dirs, etc.
- **ffmpeg and whisper.cpp are external binaries**, not npm packages. They live in `resources/binaries/` and get bundled via electron-builder's `extraResources`.
- **Use electron-vite 5.0** as the build tooling. It handles separate Vite configs for main, preload, and renderer processes via `electron.vite.config.ts`. Do NOT set up raw Vite + Electron manually.
- **Remotion packages must ALL be the same exact version** (currently 4.0.548). Never use `^` prefix for Remotion. If one package is 4.0.548, all must be 4.0.548.
- **Use `ipcMain.handle`** for request/response. Use `webContents.send` only for push events (progress updates, file watchers).

### What NOT to do

- Do NOT install `@electron/remote` or `electron-remote`.
- Do NOT use `nodeIntegration: true` in the browser window.
- Do NOT put React components in `src/main/`.
- Do NOT put Node.js file system calls in `src/renderer/` or `src/features/`.
- Do NOT create global state stores (Redux, Zustand) until explicitly needed. Start with React context + hooks.
- Do NOT bundle whisper models or ffmpeg in the app. Download them on first use.
- Do NOT use `window.require()` — it's a security hole.
- Do NOT add any backend service, user accounts, or cloud storage. The app is local-first and serverless (backend-API track retired 2026-08-16 — see PLAN.md "No backend API"). Outbound network is limited to: provider APIs with the user's own keys, the update/announcement feeds, first-use binary/model downloads, and opt-in crash reports to the self-hosted GlitchTip (Sentry SDK, `VITE_SENTRY_DSN`).
- Do NOT embed any credentials, secrets, or access keys in the app bundle.
- Do NOT send provider API keys to the renderer process. The main process holds keys (safeStorage) and adds them to HTTP request headers; the renderer only ever sees has-key booleans.

## How to work on this project

### Starting a piece of work

1. Read the top of `internal/STATUS.md` and the plan it names (`internal/release-<version>/PLAN.md`).
2. Implement feature by feature, testing each before moving to the next.
3. Add an entry at the top of `internal/STATUS.md` when the work is done.

### Adding a new feature module

1. Create the folder under `src/features/{feature-name}/`.
2. Add: `components/`, `hooks/`, `services/`, `types.ts`.
3. Create barrel export: `index.ts` that re-exports public API.
4. If it needs IPC: add channel definitions in `src/shared/ipc/channels.ts` and types in `src/shared/ipc/types.ts`.
5. Register IPC handlers in `src/main/ipc/`.
6. Add the screen to `src/renderer/routes.tsx`.

### Adding a new IPC channel

1. Add the channel name in `src/shared/ipc/channels.ts`:
   ```ts
   export const IPC_CHANNELS = {
     // ... existing
     MY_NEW_CHANNEL: 'my:new:channel',
   } as const;
   ```
2. Add request/response types in `src/shared/ipc/types.ts`:
   ```ts
   export interface MyNewChannelRequest { /* ... */ }
   export interface MyNewChannelResponse { /* ... */ }
   ```
3. Implement handler in `src/main/ipc/`:
   ```ts
   ipcMain.handle(IPC_CHANNELS.MY_NEW_CHANNEL, async (event, req: MyNewChannelRequest): Promise<MyNewChannelResponse> => {
     // ...
   });
   ```
4. Expose in preload: `src/shared/ipc/preload.ts`.
5. Use in renderer via the `window.api.myNewChannel()` function.

## Build & development commands

```bash
pnpm run dev          # Start dev server + Electron
pnpm run build        # Build for production
pnpm run build:mac    # Build .dmg for macOS
pnpm run build:win    # Build .exe for Windows
pnpm run check:types  # TypeScript type gate (baseline-checked via scripts/check-types.mjs)
pnpm exec vitest run       # Unit tests
```

> There is NO `lint` or `type-check` script — `check:types` is the gate, and it
> compares error counts against a recorded baseline (web/node) rather than
> requiring zero.

## File naming conventions

| Type | Pattern | Example |
|------|---------|---------|
| React component | `PascalCase.tsx` | `FileTree.tsx` |
| Hook | `useCamelCase.ts` | `useFileTree.ts` |
| Service | `kebab-case.ts` | `file-manager.ts` |
| Types | `types.ts` | `types.ts` |
| IPC handler | `*-handlers.ts` | `render-handlers.ts` |
| Constants | `constants.ts` | `constants.ts` |
| Utility | `kebab-case.ts` | `paths.ts` |

## Testing approach

- **Phase 0-3:** manual testing is fine. Focus on getting the shell stable.
- **Phase 4+:** add unit tests for services (props-parser, queue-manager, caption-builder).
- **IPC handlers:** test with mock electron IPC in vitest.
- **Components:** only test complex interactive components (FileTree, Timeline). Skip simple display components.
- **Never interrupt the user's work:** every app launch made for testing sets `VIDTSX_QUIET_WINDOWS=1` (windows off screen, no focus taken; `playwright.config.ts` sets it for the app tests). Show the app only when the user asks to see it.
- **Driving the real app:** `docs/ui-automation-cdp.md` — dev launch recipe and the visibility rule that keeps automated clicks off hidden screens (every visited screen stays mounted).

## Package installation

When a phase requires new packages:
- Always pin exact versions in package.json.
- Run `pnpm install` once, then verify the app still launches before writing feature code.
- Never install packages speculatively — only when actively implementing the feature that needs them.

## Rules every change follows

The check command is `pnpm run check`. These rules apply to new code; old code is not restructured to meet them.

- (Testing) Every feature has tests for the normal case and at least one failure case, and the check command runs them all.
- (Error handling) A failure shows the user a plain message and is logged with detail. No raw error or stack trace reaches the screen.
- (Input validation) Every input is checked on the server for type, size and allowed values. Bad input gets a clear error and is never saved. Here "the server" is the main process: IPC handlers and the door's calls.
- (Secure defaults) With a setting missing, the app takes the safe path: debug mode off, new things private, access refused.
- (HTTP status codes) Errors return the matching status code (not found, not allowed, bad input), never a success code with an error inside.
- (SQL injection) Every query passes user input as parameters. Input containing quotes and SQL words is treated as plain text.
- (Wording) Text users see follows "Wording rules" in UI_SPEC.md: short and plain, no em dashes, no internal names, no raw errors.
- (Screen states) Every screen that loads data shows a loading state, an empty state and an error state. Tests force each one.
- (Accessibility) Every page works by keyboard alone, form fields have labels, and an automated accessibility scan reports no serious problems.
- (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.

### Known scan findings (ignored by name)

The two scans in `pnpm run check` ignore only what is listed here; nothing else is ignored.

- **Secret scan** (`scripts/check/secret-allowlist.json`): no findings in the tracked files or HEAD's history on 2026-12-04 (main 33dcc9d7), so nothing is ignored.
- **Dependency scan** (`scripts/check/audit-allowlist.json`, ignored by advisory id): 21 high/critical advisories, all in `tar` (every other package from T00's scan was fixed by T44 to T74 in `internal/release-1.6/tasks/`). All but GHSA-9239-v992-p74f and the two T93 ids were already on main 33dcc9d7; remove the ids here and in the allowlist when the tar 8 port (T75) lands. GHSA-343g-5v7x-x325 and GHSA-5qxq-cgm8-6j7r (published after 1.5.3) were accepted by Hasan 2026-12-09 until T75 (port to tar 8), task T93 option a.
  - `tar` (21 incl. critical): GHSA-23hp-3jrh-7fpw, GHSA-343g-5v7x-x325, GHSA-3wwj-8j6r-q339, GHSA-4pf9-5fpx-xmr6, GHSA-5qxq-cgm8-6j7r, GHSA-7c32-79xj-j3jp, GHSA-8x88-c5mf-7j5w, GHSA-9239-v992-p74f, GHSA-9hmx-4f52-v64x, GHSA-ffhw-4r4q-5cwv, GHSA-gvrf-jx37-rjv5, GHSA-hqgx-p3r3-2cfg, GHSA-jmj2-9c5q-vw73, GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-ph3c-p786-j4rp, GHSA-qv2w-fc3h-pm27, GHSA-r292-9mhp-454m, GHSA-rgjp-p5j7-w36x, GHSA-wpwg-r92p-fjjh, GHSA-xm6h-2993-3ch9. Reason: pre-existing on main 33dcc9d7 (tar, direct), plus GHSA-9239-v992-p74f published after T00 and the two T93 ids published after 1.5.3. Every one is fixed only in tar 8, an API rewrite that breaks the archive extractor and the build tools; Hasan kept tar on 7.5.13 for 1.5.3 (2026-12-05). Port tracked in T75.
