# T01: MOSS-Image generates an image from files on disk

Milestone: M1 · Type: build · Depends on: T00

## What to build
With the four MOSS-Image files already in the models folder (model, text encoder, VAE, tokenizer), the user picks MOSS-Image in the Image Studio, types a prompt and gets a 1024×1024 picture. The app knows MOSS-Image as its own family with its own defaults: 50 steps, CFG 3, text-to-image only. Plan step 0.

## Blocks
None

## Done when
- [ ] A MOSS-Image model with its three companions on disk shows as ready and generates a valid image
- [ ] The engine is started with the model, the text encoder, the VAE and the tokenizer file (`--diffusion-model`, `--llm`, `--vae`, `--tokenizer`)
- [ ] The defaults are 1024×1024, 50 steps, CFG 3; image-to-image and reference inputs are not offered for this family
- [ ] With a companion missing, the model shows which files are missing and Generate is not offered
- [ ] A custom-imported MOSS-Image file can be set to the `moss` family by the user
- [ ] The pinned engine's help text (the fixture under `src/local-image-engine/__fixtures__/`) contains every flag the runner sends for this family

## How to test
- Code tests: the family preset and parameter schema; the runner's argument list for a MOSS job, with and without offload; the missing-companion state.
- App test: on the dev laptop, generate one image with the Q4_0 model. This is the first real run, so note the time and peak memory for T04.
- First check whether the runner already passes `--tokenizer`; if not, add a tokenizer companion kind.

## Needs from you
None
