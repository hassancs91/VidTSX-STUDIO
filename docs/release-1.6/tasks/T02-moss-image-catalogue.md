# T02: MOSS-Image is in the catalogue with a one-click download

Milestone: M1 · Type: build · Depends on: T01

## What to build
MOSS-Image SFT appears in the AI Models catalogue in two sizes (Q4_0 as the default, Q8_0). One click downloads the model and its three companions. The card shows the licence (Apache-2.0). The fit badge counts the model and the text encoder together, so a small card is warned before the download. Plan step 0.

## Blocks
None

## Done when
- [x] The catalogue lists MOSS-Image SFT Q4_0 and Q8_0 with sizes that match the Hugging Face API
- [x] One click downloads the model, the Qwen3.5-9B Q4_K_M encoder, the FLUX.2 VAE and `tokenizer.json`; a companion already on disk is not downloaded again
- [x] Every download link answers (the project's link test covers the new entries)
- [x] The card shows the licence as Apache-2.0 and the licence test passes for the new entries
- [x] The fit badge and the generate check use the model plus the encoder, not the model alone
- [x] A download that stops halfway is shown as incomplete and can be resumed or retried; the model is not shown as ready

## How to test
- Code tests: registry entries, companions, licences, links (`model-registry.test.ts`, `model-registry.links.test.ts`, `model-licences.test.ts`), and the fit input for the family.
- App test: on a fresh profile, download MOSS-Image from the catalogue and generate one image.
- Confirm each byte size against `https://huggingface.co/api/models/<repo>?blobs=true` before writing it.

## Needs from you
None

## Result (worker 3, 2026-12-05)
- Catalogue: `moss-image-sft-q4` (3,327,400,800 B) and `moss-image-sft-q8` (5,705,571,168 B) in model-registry.ts; sizes and sha256 from the HF API (?blobs=true) on 2026-12-05. Not "recommended" (T04 decides).
- Companions now carry link + size + sha256: Qwen3.5-9B-Q4_K_M.gguf (5,680,522,464), flux2-vae.safetensors from Comfy-Org/MOSS-Image (336,211,292, same sha as FLUX2_VAE; FLUX2_VAE itself stays link-only per X70), tokenizer.json saved as tokenizer_qwen3.5.json (19,989,325). Licence Apache-2.0 on all.
- Fit: new src/local-image-engine/fit-size.ts; FAMILY_REQUIREMENTS.moss.countEncoders = true, so the badge and the generation guard grade model + encoder (Q4 card: "12 GB GPU · CPU offload", was "Fits" from the file alone). Tokenizer left out of the memory plan.
- Tests: model-registry.test.ts (MOSS block), model-licences.test.ts (MOSS block), fit-size.test.ts, sdimage-download-moss.test.ts (all four files in order with sha; a companion on disk is skipped; a companion that stops halfway leaves the model "needs files" and a retry fetches only it; a model that stops halfway fails the click), links test covers MOSS_COMPANIONS (CHECK_LINKS=1: all 5 MOSS URLs OK, sizes match).
- App test (built app, fresh isolated profile, port 9351): AI -> Image -> All models -> MOSS-Image SFT Q4 card showed "MOSS-Image · 12 GB GPU · CPU offload · 3.3 GB · Licence Apache-2.0"; clicking Download fetched Model (1/4) ... all four files at their exact sizes in ~20 min; mid-way (encoder .part) the scan showed the model ready:false with issues llm/vae/tokenizer; after, ready:true. window.api.imageGenerate 1024x1024 at defaults: success in 273.5 s, auto move text-encoder-cpu, a correct picture. Downloads and profile removed afterwards.
- npm run check: all PASS except the dependency scan (only the two new advisories, fixed by T44/T48).
