# T00: Set up the safety net

Milestone: M0 · Type: build · Depends on: none

## What to build
The app already exists, so this task only puts a safety net under the work that follows. A worktree is made from `main` on a new work branch, the plan and these task files are copied into it, and one command checks everything: types, unit tests, a smoke test that starts the app, and two scans. Old code is not restructured.

## Blocks
Git, Branches, Env vars, Secrets, CLAUDE.md, Dependency scanning, Secret scanning, Playwright

## Done when
- [x] (Git) The project is a git repository, with its first commit on the work branch, not on the main branch.
- [x] (Branches) Build work happens on a branch, not directly on the main branch.
- [x] (Env vars) Settings that differ per machine come from the environment, and the app starts from the example env file once its values are filled in.
- [x] (Secrets) The real env file is ignored by git, the app reads every key and password from the environment, and the example env file holds no real values.
- [x] (CLAUDE.md) CLAUDE.md exists, names the one check command, links to docs/release-1.6/PLAN.md, and lists the "Rules every change follows". The check command runs type checks and every test, and it passes.
- [x] (Dependency scanning) The check command scans the project's packages for known security problems, and fails when it finds a serious one.
- [x] (Secret scanning) The check command scans the tracked files and the git history for keys and passwords, and fails when it finds one.
- [x] (Playwright) One smoke test starts the app and loads its main page, and the check command runs it.
- [x] The work branch is `release-1.5.3`, in its own worktree under `.vidtsx-temp/`, made from `origin/main`
- [x] `docs/release-1.6/PLAN.md` and `docs/release-1.6/tasks/` are in the worktree and committed there
- [x] The "Rules every change follows" section from the main checkout's CLAUDE.md is in the worktree's CLAUDE.md
- [x] `npm run check` is the one check command: `check:types` (against its baseline), `vitest run`, the smoke test and the two scans

## How to test
- Code tests: none new. The check command wraps the tests the project already has.
- App test: run `npm run check` in the worktree; the smoke test starts its own copy of the app on its own profile (`--user-data-dir`) and never reuses a running one. See `docs/ui-automation-cdp.md` for the launch recipe.
- Each scanning tool is installed inside the project as a dev dependency, or run through the package manager. Pin exact versions.
- The secret scan never reads or prints the real env file.
- What the scans find in the old code or its history does not block this task. List each finding in CLAUDE.md with its reason and ignore it by name, and write one new task per finding. A key found in the history becomes a `you` task to replace that key. Nothing else is ignored.
- The project uses `npm install --legacy-peer-deps`; check `npm ls` afterwards.

## Needs from you
None
