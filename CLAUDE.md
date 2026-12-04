# CLAUDE.md — Instructions for Claude Code

> **Read PLAN.md first.** It contains the full architecture, folder structure, and phase breakdown.
> **Read UI_SPEC.md** before building any UI component. It defines every color, spacing value, and layout.
> **Read STATUS.md** to know what has been completed and what to work on next.

## Project context

This is VidTSX Studio, an Electron desktop app for rendering TSX video compositions using Remotion. The codebase follows a strict modular architecture. Every decision should favor modularity and maintainability over cleverness.

**We are developing on Windows.** All paths, commands, and file operations must work on Windows. Use `path.join()` for file paths, forward slashes in imports, and test with PowerShell commands. Do not assume macOS/Linux behavior.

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
- **Remotion packages must ALL be the same exact version** (currently 4.0.435). Never use `^` prefix for Remotion. If one package is 4.0.435, all must be 4.0.435.
- **Use `ipcMain.handle`** for request/response. Use `webContents.send` only for push events (progress updates, file watchers).

### What NOT to do

- Do NOT install `@electron/remote` or `electron-remote`.
- Do NOT use `nodeIntegration: true` in the browser window.
- Do NOT put React components in `src/main/`.
- Do NOT put Node.js file system calls in `src/renderer/` or `src/features/`.
- Do NOT create global state stores (Redux, Zustand) until explicitly needed. Start with React context + hooks.
- Do NOT bundle whisper models or ffmpeg in the app. Download them on first use.
- Do NOT use `window.require()` — it's a security hole.
- Do NOT add any backend service, user accounts, or cloud storage. The app is local-first and serverless (backend-API track retired 2026-08-16 — see PLAN.md "No backend API"). Outbound network is limited to: provider APIs with the user's own keys, the update/announcement feeds, and first-use binary/model downloads.
- Do NOT embed any credentials, secrets, or access keys in the app bundle.
- Do NOT send provider API keys to the renderer process. The main process holds keys (safeStorage) and adds them to HTTP request headers; the renderer only ever sees has-key booleans.

## How to work on this project

### Starting a new phase

1. Read `STATUS.md` to confirm the current phase.
2. Read the relevant phase section in `PLAN.md`.
3. Create all files for that phase with proper folder structure.
4. Implement feature by feature, testing each before moving to the next.
5. Update `STATUS.md` when the phase is complete.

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
npm run dev          # Start dev server + Electron
npm run build        # Build for production
npm run build:mac    # Build .dmg for macOS
npm run build:win    # Build .exe for Windows
npm run check:types  # TypeScript type gate (baseline-checked via scripts/check-types.mjs)
npx vitest run       # Unit tests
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
- **Driving the real app:** `docs/ui-automation-cdp.md` — dev launch recipe and the visibility rule that keeps automated clicks off hidden screens (every visited screen stays mounted).

## Package installation

When a phase requires new packages:
- Always pin exact versions in package.json.
- Run `npm install` once, then verify the app still launches before writing feature code.
- Never install packages speculatively — only when actively implementing the feature that needs them.

## Rules every change follows

For the work planned in [docs/release-1.6/PLAN.md](docs/release-1.6/PLAN.md) (tasks in `docs/release-1.6/tasks/`). The check command is `npm run check` (added by task T00). These rules apply to new code; old code is not restructured to meet them.

- (Testing) Every feature has tests for the normal case and at least one failure case, and the check command runs them all.
- (Error handling) A failure shows the user a plain message and is logged with detail. No raw error or stack trace reaches the screen.
- (Input validation) Every input is checked on the server for type, size and allowed values. Bad input gets a clear error and is never saved. Here "the server" is the main process: IPC handlers and the door's calls.
- (Secure defaults) With a setting missing, the app takes the safe path: debug mode off, new things private, access refused.
- (HTTP status codes) Errors return the matching status code (not found, not allowed, bad input), never a success code with an error inside.
- (SQL injection) Every query passes user input as parameters. Input containing quotes and SQL words is treated as plain text.
- (Screen states) Every screen that loads data shows a loading state, an empty state and an error state. Tests force each one.
- (Accessibility) Every page works by keyboard alone, form fields have labels, and an automated accessibility scan reports no serious problems.
- (Modularity) Each file has one job that can be said in one line, and no file has become a catch-all.
- (Separation) Screen code, business rules and data access live in separate places, and the rules can be tested without the screen.
- (Structured logs) The app logs errors and key events with a time, a level and a message, and never logs a secret or a password.

### Known scan findings (ignored by name)

The two scans in `npm run check` ignore only what is listed here; nothing else is ignored.

- **Secret scan** (`scripts/check/secret-allowlist.json`): no findings in the tracked files or HEAD's history on 2026-12-04 (main 33dcc9d7), so nothing is ignored.
- **Dependency scan** (`scripts/check/audit-allowlist.json`, ignored by advisory id): 103 high/critical advisories in 31 packages, all already on main 33dcc9d7 before this work. Each package has a fix task (T44 to T74 in `docs/release-1.6/tasks/`); remove a package's ids here and in the allowlist when its task lands.
  - `cross-spawn` (2 incl. critical): GHSA-ghv9-86vm-4v8m, GHSA-m6qr-m48x-3xhh. Reason: pre-existing on main 33dcc9d7 (cross-spawn, transitive); fix tracked in T44.
  - `protobufjs` (6 incl. critical): GHSA-66ff-xgx4-vchm, GHSA-685m-2w69-288q, GHSA-75px-5xx7-5xc7, GHSA-jvwf-75h9-cwgg, GHSA-wcpc-wj8m-hjx6, GHSA-xq3m-2v4x-88gg. Reason: pre-existing on main 33dcc9d7 (protobufjs, transitive); fix tracked in T45.
  - `proxy-addr` (1 incl. critical): GHSA-jqcg-44mw-7w3h. Reason: pre-existing on main 33dcc9d7 (proxy-addr, transitive); fix tracked in T46.
  - `simple-git` (4 incl. critical): GHSA-858h-whjf-mvg5, GHSA-g4wm-2vf7-vfgr, GHSA-hffm-xvc3-vprc, GHSA-x6jw-m9v5-85vh. Reason: pre-existing on main 33dcc9d7 (simple-git, transitive); fix tracked in T47.
  - `tar` (18 incl. critical): GHSA-23hp-3jrh-7fpw, GHSA-3wwj-8j6r-q339, GHSA-4pf9-5fpx-xmr6, GHSA-7c32-79xj-j3jp, GHSA-8x88-c5mf-7j5w, GHSA-9hmx-4f52-v64x, GHSA-ffhw-4r4q-5cwv, GHSA-gvrf-jx37-rjv5, GHSA-hqgx-p3r3-2cfg, GHSA-jmj2-9c5q-vw73, GHSA-mhqm-9wj8-w7r4, GHSA-mpg7-vg3p-wc3m, GHSA-ph3c-p786-j4rp, GHSA-qv2w-fc3h-pm27, GHSA-r292-9mhp-454m, GHSA-rgjp-p5j7-w36x, GHSA-wpwg-r92p-fjjh, GHSA-xm6h-2993-3ch9. Reason: pre-existing on main 33dcc9d7 (tar, direct); fix tracked in T48.
  - `@modelcontextprotocol/sdk` (2 high): GHSA-22jm-h49p-29qw, GHSA-46jr-4wx8-v453. Reason: pre-existing on main 33dcc9d7 (@modelcontextprotocol/sdk, direct); fix tracked in T49.
  - `@xmldom/xmldom` (13 high): GHSA-27p8-2357-5qqv, GHSA-2v35-w6hq-6mfw, GHSA-4w3w-2rp5-g8jm, GHSA-8344-3jmq-59r6, GHSA-93r5-fhx6-vmg9, GHSA-965w-775f-mr7g, GHSA-c7q8-3ch8-vqpv, GHSA-f6ww-3ggp-fr8h, GHSA-j759-j44w-7fr8, GHSA-w2rr-34g9-rvrj, GHSA-wh4c-j3r5-mjhp, GHSA-x4fp-j954-r2f4, GHSA-x6wf-f3px-wcqx. Reason: pre-existing on main 33dcc9d7 (@xmldom/xmldom, transitive); fix tracked in T50.
  - `adm-zip` (5 high): GHSA-7q85-xj36-vmfc, GHSA-8238-w5pm-2374, GHSA-j5f4-cc29-5x44, GHSA-rcw4-f5rp-g42v, GHSA-xcpc-8h2w-3j85. Reason: pre-existing on main 33dcc9d7 (adm-zip, transitive); fix tracked in T51.
  - `app-builder-lib` (1 high): GHSA-7g7r-gx96-252g. Reason: pre-existing on main 33dcc9d7 (app-builder-lib, transitive); fix tracked in T52.
  - `body-parser` (1 high): GHSA-27r3-jxmh-p828. Reason: pre-existing on main 33dcc9d7 (body-parser, transitive); fix tracked in T53.
  - `brace-expansion` (5 high): GHSA-3jxr-9vmj-r5cp, GHSA-6j4f-fj2g-mc7p, GHSA-mh99-v99m-4gvg, GHSA-qhr7-859c-m2p7, GHSA-rgw5-rvv9-x895. Reason: pre-existing on main 33dcc9d7 (brace-expansion, transitive); fix tracked in T54.
  - `browserslist` (2 high): GHSA-73wf-gq98-2v4g, GHSA-c83g-rgw3-j3cx. Reason: pre-existing on main 33dcc9d7 (browserslist, transitive); fix tracked in T55.
  - `builder-util-runtime` (1 high): GHSA-p2f4-r6v6-j797. Reason: pre-existing on main 33dcc9d7 (builder-util-runtime, transitive); fix tracked in T56.
  - `d3-color` (1 high): GHSA-36jr-mh4h-2g58. Reason: pre-existing on main 33dcc9d7 (d3-color, transitive); fix tracked in T57.
  - `dompurify` (1 high): GHSA-hrxw-jjj6-2g2j. Reason: pre-existing on main 33dcc9d7 (dompurify, transitive); fix tracked in T58.
  - `electron` (8 high): GHSA-9f4c-93c8-jc8g, GHSA-9qh4-3jw8-366w, GHSA-gr2m-v5gq-v685, GHSA-h7rp-cf8h-j98x, GHSA-hq2x-r82h-9wj4, GHSA-j84w-jfhq-vhvj, GHSA-jr5w-w6x2-84p9, GHSA-v3j7-r9gq-3gjw. Reason: pre-existing on main 33dcc9d7 (electron, direct); fix tracked in T59.
  - `extract-zip` (2 high): GHSA-7pqw-9j4j-h8q3, GHSA-jmr9-qjv8-65gv. Reason: pre-existing on main 33dcc9d7 (extract-zip, transitive); fix tracked in T60.
  - `fast-uri` (8 high): GHSA-4c8g-83qw-93j6, GHSA-7p8r-x3mc-p8w7, GHSA-f65p-4m7j-42xc, GHSA-jqff-g426-hqxp, GHSA-q3j6-qgpj-74h6, GHSA-qw65-cvwx-89v3, GHSA-v2hh-gcrm-f6hx, GHSA-v39h-62p7-jpjc. Reason: pre-existing on main 33dcc9d7 (fast-uri, transitive); fix tracked in T61.
  - `form-data` (1 high): GHSA-hmw2-7cc7-3qxx. Reason: pre-existing on main 33dcc9d7 (form-data, transitive); fix tracked in T62.
  - `js-yaml` (3 high): GHSA-2883-xcg3-v3hh, GHSA-52cp-r559-cp3m, GHSA-5p4m-2wfm-xmqj. Reason: pre-existing on main 33dcc9d7 (js-yaml, transitive); fix tracked in T63.
  - `lodash` (1 high): GHSA-r5fr-rjxr-66jc. Reason: pre-existing on main 33dcc9d7 (lodash, transitive); fix tracked in T64.
  - `nanoid` (3 high): GHSA-28wg-ghj8-5hjv, GHSA-2v37-7h3g-55p8, GHSA-xwg4-73v4-xw9w. Reason: pre-existing on main 33dcc9d7 (nanoid, transitive); fix tracked in T65.
  - `path-to-regexp` (2 high): GHSA-37ch-88jc-xwx2, GHSA-rhx6-c78j-4q9w. Reason: pre-existing on main 33dcc9d7 (path-to-regexp, transitive); fix tracked in T66.
  - `picomatch` (1 high): GHSA-c2c7-rcm5-vvqj. Reason: pre-existing on main 33dcc9d7 (picomatch, transitive); fix tracked in T67.
  - `postcss` (2 high): GHSA-6g55-p6wh-862q, GHSA-r28c-9q8g-f849. Reason: pre-existing on main 33dcc9d7 (postcss, transitive); fix tracked in T68.
  - `sharp` (3 high): GHSA-f88m-g3jw-g9cj, GHSA-rgj7-g3m4-5g8c, GHSA-wq5f-xc86-pv6w. Reason: pre-existing on main 33dcc9d7 (sharp, transitive); fix tracked in T69.
  - `source-map-js` (1 high): GHSA-68fv-2mgg-jv7q. Reason: pre-existing on main 33dcc9d7 (source-map-js, transitive); fix tracked in T70.
  - `tmp` (1 high): GHSA-ph9p-34f9-6g65. Reason: pre-existing on main 33dcc9d7 (tmp, transitive); fix tracked in T71.
  - `vite` (1 high): GHSA-587h-7wmj-h5pm. Reason: pre-existing on main 33dcc9d7 (vite, direct); fix tracked in T72.
  - `ws` (2 high): GHSA-37g9-w4hg-h9qr, GHSA-96hv-2xvq-fx4p. Reason: pre-existing on main 33dcc9d7 (ws, transitive); fix tracked in T73.
  - `zod` (1 high): GHSA-mrhx-c7xc-m3w5. Reason: pre-existing on main 33dcc9d7 (zod, direct); fix tracked in T74.
