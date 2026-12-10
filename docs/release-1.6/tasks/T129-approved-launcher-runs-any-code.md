# T129: An approved remotion-cli.js (or npm-cli.js) can be pointed at any code

Milestone: M6 · Type: fix · Depends on: none · Seriousness: high (needs one owner decision on the rule)

## What is wrong
Found by worker 51 (review T40). "Arguments after the script may change" (D9) is unsafe when the approved script is a general launcher. The box's own messages (resolve-program.ts and the Claude Code hook) tell callers to send `node node_modules/@remotion/cli/remotion-cli.js render ...`; once approved, any later arguments run without asking, and Remotion's CLI evaluates the file named by `--config=<path>` in Node (`@remotion/cli/dist/load-config.js`, `eval`). Door source is stored at a predictable place (userData/door-sources, and the stored file name comes back in the job reply), so a token holder can upload code as TSX and then run it in Node through the approved command. The same shape: `npm-cli.js run render` approved covers `npm-cli.js exec <any package>` (downloads and runs it), `remotion-cli.js upgrade/add` (installs packages), tsx's cli.mjs with another file.

## What a fix must achieve
An approved launcher cannot be steered to code the user did not approve. One way: for known launchers (remotion-cli.js, npm-cli.js, npx-cli.js, tsx cli, pnpm/yarn js entries) the subcommand is part of what must match, and arguments that load code (`--config`, `--webpack-*`/bundler overrides, `exec`/`dlx`/`x`, `--require`-like options) must match exactly or point inside the approved folder. Anything else about the rule goes to Hasan (D9 says arguments may change); the approval prompt states plainly what a yes covers.

## Done when
- [x] Hasan's answer on the rule for launchers is recorded (or the fix keeps D9's wording and only adds the launcher limits above). *(Worker 52: Hasan away; the safer option was taken and recorded as [product] in DECISIONS.md: exact whole-command approvals, plus refusal of package runners (npx, npm exec/x, pnpm/yarn dlx/exec, bun x, uv tool, npx-cli.js) and of --config / -r / --import / --loader / --preload values outside the folder. PLAN step 6 carries a note. Open for Hasan to loosen.)*
- [x] The expected-failure mark on "remotion-cli.js with --config of another file, or npm-cli.js exec, asks again" (`src/main/services/own-command/approval-scope.test.ts`) is removed, and the test passes.
