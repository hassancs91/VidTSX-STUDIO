# T91: The long-prompt hint promises 5× slower; the T4 measures about 1.4×

Milestone: M1 · Type: fix · Depends on: none · Seriousness: low (a scary, wrong number on screen; may push users to cut good prompts)

## What is wrong
Found by review T05 (worker 18, 2026-12-06, installed app on the Vagon T4, MOSS-Image SFT Q4, 1024², seed 42, nothing moved to the CPU, warm file cache). T85's factor (`promptSlowdownFactor`, 8,000 characters ≈ 5.1×) came from worker 15's single run (28 s per step). Re-timed twice:

| Prompt | 4 steps | 12 steps | Per step | 50 steps (est.) |
|---|---|---|---|---|
| 80 characters | 38.2 s | 90.1 s | 6.5 s | ≈ 336 s |
| 8,000 characters | 49.7 s | 120.5 s (×2) | 8.85 s | ≈ 457 s |

So 8,000 characters cost about 1.4× per step and 1.36× in total. Image Studio says "Expect about 5× the usual time."

## What a fix must achieve
The hint's estimate matches the measured slowdown (about 1.4× at 8,000 characters, linear from 1× at a short prompt), or the hint drops the number. The measurements doc keeps both runs and says which one the factor uses.

## Done when
- [x] The expected-failure marks on "the factor for 8,000 characters is near the measured 1.4×" and "the hint does not promise about 5× for 8,000 characters" (`src/features/image-studio/services/long-prompt-hint-review.test.ts`) are removed, and the tests pass.
- [x] `long-prompt-hint.test.ts` no longer pins 28 / 5.5.

## Fix (worker 19, 2026-12-06)
`promptSlowdownFactor` now uses worker 18's re-timed T4 run: 1× for a short prompt rising linearly to 8.85 / 6.5 s per step ≈ 1.36× at 8,000 characters. The hint rounds to one decimal ("Expect about 1.4× the usual time" at 8,000 characters, "about 1.1×" at 1,500). The measurements doc keeps both runs and says the factor uses worker 18's. `long-prompt-hint.test.ts` pins the new ratio (and 1× for an empty prompt); both review tests pass as normal tests. No GPU re-check needed: the number is the T4 measurement itself.
