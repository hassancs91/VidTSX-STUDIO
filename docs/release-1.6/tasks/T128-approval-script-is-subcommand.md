# T128: An approval for "bun run x" or "node --opt value x" covers any script

Milestone: M6 · Type: fix · Depends on: none · Seriousness: high (runs code the user never approved)

## What is wrong
Found by worker 51 (review T40). `command-identity.ts` takes the first word that does not start with `-` as the script. For a subcommand runner that word is the subcommand, not the script: an approved `bun run scripts/render.ts` stores "script" = `<folder>\run`, so `bun run C:\anywhere\evil.ts` is treated as the same command and runs with no ask. The same holds for `deno run`, and for any program outside the node/python/powershell/cmd/bash families (`uv run`, `wsl sh`, `conda run`, ...), where the first plain word may be a subcommand or an input file. For node, an option that takes its value after a space and is not in `VALUE_FLAGS` (for example `--disable-warning ExperimentalWarning`, `--unhandled-rejections strict`; node accepts both, checked on node 22) makes the value the "script", so the real script after it can be any file. A token holder at the door can then run any code after one ordinary approval, which is what D9 and PLAN section 5 rely on to stop.

## What a fix must achieve
An approval covers only the program plus the real script file in the same folder (D9). For bun/deno the subcommand is part of the lead and the file after it is the script; inline forms (`bun -e`, `deno eval`) stay exact. A program whose script position is not known for certain (an unknown family, or an option whose arity is unknown before the script) is approved as an exact whole command, not "program + first plain word". The approval prompt's wording matches the rule that was applied.

## Done when
- [x] A test covers bun run, deno run, uv run, an unknown program with a subcommand, and node with a space-valued option before the script: another script asks again. *(Worker 52: per the orchestrator's brief the safer rule was applied: an approval binds the exact whole command, so the same script with other trailing arguments now ASKS AGAIN for every program; only the script word may be spelt another way. The test `approval-scope.test.ts` states that rule. DECISIONS [product] W52 T128/T129; Hasan can loosen it.)*
- [x] The expected-failure mark on "a subcommand runner (bun run, deno run, uv run) or a space-valued node option does not free the script" (`src/main/services/own-command/approval-scope.test.ts`) is removed, and the test passes.
