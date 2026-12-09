# T01: MOSS-Image generates an image from files on disk

Milestone: M1 · Type: build · Depends on: T00

## What to build
With the four MOSS-Image files already in the models folder (model, text encoder, VAE, tokenizer), the user picks MOSS-Image in the Image Studio, types a prompt and gets a 1024×1024 picture. The app knows MOSS-Image as its own family with its own defaults: 50 steps, CFG 3, text-to-image only. Plan step 0.

## Blocks
None

## Done when
- [x] A MOSS-Image model with its three companions on disk shows as ready and generates a valid image
- [x] The engine is started with the model, the text encoder, the VAE and the tokenizer file (`--diffusion-model`, `--llm`, `--vae`, `--tokenizer`)
- [x] The defaults are 1024×1024, 50 steps, CFG 3; image-to-image and reference inputs are not offered for this family
- [x] With a companion missing, the model shows which files are missing and Generate is not offered
- [x] A custom-imported MOSS-Image file can be set to the `moss` family by the user
- [x] The pinned engine's help text (the fixture under `src/local-image-engine/__fixtures__/`) contains every flag the runner sends for this family

## How to test
- Code tests: the family preset and parameter schema; the runner's argument list for a MOSS job, with and without offload; the missing-companion state.
- App test: on the dev laptop, generate one image with the Q4_0 model. This is the first real run, so note the time and peak memory for T04.
- First check whether the runner already passes `--tokenizer`; if not, add a tokenizer companion kind.

## Needs from you
None

## Result (worker 2, 2026-12-05)
- Laptop run (RTX A3000 Laptop 6 GB, i7-11800H, Vulkan sd-cli master-1106-532d2c1, Q4_0 + Qwen3.5-9B Q4_K_M + FLUX.2 VAE + tokenizer, custom import set to `moss`, through the built app's `imageGenerate` IPC): one valid 1024x1024 PNG at the defaults (50 steps, CFG 3, euler, seed 42) in **787.5 s (13.1 min)**. The app's planner chose `--clip-on-cpu` (encoder on CPU), not `--offload-to-cpu`.
- Peak GPU memory 5,460 MiB on the card (2,454 MiB were already used by other programs before the run, so ~3.0 GiB for the run); peak sd-cli RAM 9.70 GB (working set).
- For T04: over the plan's 10-minute line on this laptop, with other sessions loading the machine; the floor in FAMILY_REQUIREMENTS.moss (6 GB / 16 GB) is provisional.
- With the encoder still downloading, the AI Models row showed "Missing llm: Qwen3.5-9B-Q4_K_M.gguf" and the model was absent from the Local provider's list (no Generate).
