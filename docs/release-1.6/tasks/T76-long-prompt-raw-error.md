# T76: An over-long prompt shows a raw Node error

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: medium (breaks the Error handling and Input validation rules)

## What is wrong
Found by review T05. Nothing in the main process caps the size of an image prompt (`handleImageGenerate` in `src/main/ipc/image-handlers.ts` passes `data.prompt` straight on). sd-cli gets the prompt as a command-line argument; past Windows' 32,767-character command line, `spawn` throws synchronously inside the Promise executor of `runSdCli` (`src/local-image-engine/sd-cli-runner.ts`). The throw skips the runner's `SdCliError` path, and the Image Studio shows the raw text "spawn ENAMETOOLONG". Checked: `spawn(sd-cli.exe, ['-p', 'x'.repeat(40000)])` throws `spawn ENAMETOOLONG` at once. A prompt of a few thousand characters stays under the limit (MOSS-Image's encoder behaviour at that length was not run live).

## What a fix must achieve
The main process refuses a prompt (and negative prompt) over a stated size with a plain message that says the prompt is too long, before the engine starts. A spawn that throws is turned into a typed error with a plain message and logged with detail. No raw Node error reaches the screen.

## Done when
- [x] The image IPC entry checks the prompt and negative prompt for type and size and refuses bad input with a clear message
- [x] A synchronous spawn failure in `runSdCli` becomes a typed error with a plain message, and is logged
- [x] A test covers a normal prompt and an over-long one
- [x] The expected-failure mark on "fails with a plain message, not the raw \"spawn ENAMETOOLONG\"" (`src/local-image-engine/sd-cli-runner-long-prompt.test.ts`) is removed, and the test passes.

## Result (worker 13)
- `src/main/services/image-prompt-validation.ts`: prompt + negative prompt must be text, at most 10,000 characters each (the Image Studio save limit; both together stay far under the 32,767 command line). Used first thing in `handleImageGenerate` (image-handlers.ts, negative prompt from `params`) and `handleSdImageGenerate` (sdimage-handlers.ts); a refusal is logged (warn) and returns a plain "The prompt is too long (N characters). Keep it under 10,000 characters."
- `runSdCli` wraps `spawn` in try/catch; `classifySpawnThrow` (sd-cli-failure.ts) maps ENAMETOOLONG to code `prompt-too-long` with a plain message, ENOENT/EACCES to the reinstall message, anything else to `spawn-failed`; logged with request id and command-line length.
- Tests: image-prompt-validation.test.ts (normal, quotes/SQL as text, over-long, non-text), image-handlers-prompt.test.ts (normal passes to engine, over-long prompt / negative refused before the engine), classifySpawnThrow cases in sd-cli-failure.test.ts, and the T76 runner test (real spawn, 42,000 chars) now passes with its expected-failure mark removed.
