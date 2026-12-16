# VidTSX Studio: architecture and direction

This page says what the app is, how the code is laid out, and which decisions are settled.
What shipped is in [docs/release-notes/](docs/release-notes/). The other docs are listed in
[docs/README.md](docs/README.md).

## What it is

A local-first desktop app for editing talking-head videos with an AI assistant and for making
motion graphics, images and video clips. Compositions are TSX, rendered with Remotion.
AI features use the user's own provider keys, a Claude subscription, or local models.

Releases ship for Windows x64. macOS and Linux can be built from source and are untested.

Stack: Electron, electron-vite, React 19, TypeScript (strict), Tailwind CSS 4, Remotion 4.
Exact versions are in `package.json`.

## Architecture principles

1. **Feature modules.** Each screen is a folder in `src/features/` with its own components,
   hooks, services and types. Features never import from each other; shared code goes in
   `src/shared/`.
2. **Main and renderer are separate.** They talk only through the typed IPC channels in
   `src/shared/ipc/`. The renderer never touches Node or Electron directly.
3. **Services hold the logic.** Components call hooks, hooks call services.
4. **One file, one job,** about 300 lines at most.
5. **Engines stand alone.** Each `src/*-engine/` folder does one kind of work (language models,
   images, video, audio, transcription, search, safety) and knows nothing about the screens.

## Where things live

```
src/
  main/        Electron main process: IPC handlers, services, paths
  preload/     The bridge that exposes window.api
  renderer/    App shell, routes, global styles
  features/    One folder per screen
  shared/      Types, IPC contracts and code used by more than one part
  *-engine/    Self-contained engines
resources/     Built-in agents, flows, templates, packs, skills and vendored libraries
scripts/       Build, packaging, checks and benchmarks
e2e/           Tests that drive the real app (Playwright)
docs/          Guides, package specs, design docs and release notes
```

## Settled decisions

### No backend API: local-first

There are no accounts, no VidTSX server and no cloud storage. Network use is limited to:

- provider APIs, called with the user's own keys
- the update feed (GitHub Releases) and the announcements feed (`vidtsx.com/app/feed.json`)
- binaries and models, downloaded on first use
- opt-in crash reports

### Keys stay in the main process

Provider keys are encrypted at rest with Electron `safeStorage` (DPAPI on Windows) when it is
available, and are added to requests in the main process. The renderer only learns whether a key exists. No secret
ships in the app bundle.

### IPC safety

Requests use `ipcMain.handle` and `ipcRenderer.invoke` on typed channels. `webContents.send` is
only for events such as progress.

### Source license

The app is released under [FSL-1.1-MIT](LICENSE.md): free to use, modify and fork, including for
commercial video work, but not to offer as a competing product. Each release becomes MIT two
years after it ships. Call it "source-available" or "fair source", not "open source". Outside
contributors sign the [CLA](CLA.md).

### Remotion versions

Every Remotion package is pinned to the same exact version. Never bump one alone.

## Where it is going

Work is planned release by release, and plans are not published here. To suggest something, open an
[issue](https://github.com/hassancs91/VidTSX-STUDIO/issues).
