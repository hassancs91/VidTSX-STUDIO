# T79: family-presets.ts grew past 300 lines with four jobs

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (Modularity rule)

## What is wrong
Found by review T05. MOSS-Image (T01, T02, T04) took `src/local-image-engine/family-presets.ts` from 245 to 329 lines, past CLAUDE.md's ~300-line limit. The file now holds four jobs: companion file definitions (FLUX and MOSS), the family presets, the per-family parameter schemas and the hardware requirements (`FAMILY_REQUIREMENTS`, `FamilyRequirement`).

## What a fix must achieve
The file is split so each part has one job that can be said in one line (for example the companion definitions and the hardware requirements in their own files), with the existing imports still resolving and no behaviour change.

## Done when
- [ ] Each resulting file has one job and is at most 300 lines; `npm run check` passes
- [ ] The expected-failure mark on "stays within the 300-line limit" (`src/local-image-engine/family-presets-size.test.ts`) is removed, and the test passes.
