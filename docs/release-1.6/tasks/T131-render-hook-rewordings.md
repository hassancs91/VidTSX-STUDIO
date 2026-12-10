# T131: The Claude Code render hook misses everyday rewordings

Milestone: M6 · Type: fix · Depends on: none · Seriousness: low-medium (the hook steers, it is not a lock)

## What is wrong
Found by worker 51 (review T40). `docs/render-box/claude-code-hook/vidtsx-render-hook.mjs` lets these direct renders through: a render inside a shell loop or `if` (`for c in ...; do npx remotion render ...; done`, the usual way to render several compositions; the words after `;` start with `do`/`then`), `pnpm remotion render` / `yarn remotion render` (run the local bin), a pinned `npx remotion@4.0.435 render`, wrappers not on the list (`nice -n 10`, `timeout 600`, `xargs`), node with a valued option before the script (`node -r dotenv/config scripts/render-all.mjs`), and versioned interpreters (`python3.12 bake.py`).

## What a fix must achieve
Shell keywords (`do`, `then`, `else`, `elif`, `!`, `time`) are skipped before the program; `pnpm`/`yarn <bin>` is read like `pnpm exec <bin>`; a `name@version` package is read as `name`; common wrappers and their options (`nice`, `timeout`, `xargs`, `stdbuf`, `env -i`) are skipped; node/python valued options are skipped; `pythonX.Y` counts as python. Commands that only mention the words (grep, git commit -m, cat, node --check) still pass.

## Done when
- [x] The hook's matcher table test (`claude-code-hook.test.ts`) still passes.
- [x] The expected-failure mark on "each of these direct renders is blocked" (`src/main/services/own-command/claude-code-hook-bypass.test.ts`) is removed, and the test passes.
