# T02: MOSS-Image is in the catalogue with a one-click download

Milestone: M1 · Type: build · Depends on: T01

## What to build
MOSS-Image SFT appears in the AI Models catalogue in two sizes (Q4_0 as the default, Q8_0). One click downloads the model and its three companions. The card shows the licence (Apache-2.0). The fit badge counts the model and the text encoder together, so a small card is warned before the download. Plan step 0.

## Blocks
None

## Done when
- [ ] The catalogue lists MOSS-Image SFT Q4_0 and Q8_0 with sizes that match the Hugging Face API
- [ ] One click downloads the model, the Qwen3.5-9B Q4_K_M encoder, the FLUX.2 VAE and `tokenizer.json`; a companion already on disk is not downloaded again
- [ ] Every download link answers (the project's link test covers the new entries)
- [ ] The card shows the licence as Apache-2.0 and the licence test passes for the new entries
- [ ] The fit badge and the generate check use the model plus the encoder, not the model alone
- [ ] A download that stops halfway is shown as incomplete and can be resumed or retried; the model is not shown as ready

## How to test
- Code tests: registry entries, companions, licences, links (`model-registry.test.ts`, `model-registry.links.test.ts`, `model-licences.test.ts`), and the fit input for the family.
- App test: on a fresh profile, download MOSS-Image from the catalogue and generate one image.
- Confirm each byte size against `https://huggingface.co/api/models/<repo>?blobs=true` before writing it.

## Needs from you
None
