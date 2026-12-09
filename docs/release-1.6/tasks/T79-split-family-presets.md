# T79: family-presets.ts grew past 300 lines with four jobs

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low (Modularity rule)

## What is wrong
Found by review T05. MOSS-Image (T01, T02, T04) took `src/local-image-engine/family-presets.ts` from 245 to 329 lines, past CLAUDE.md's ~300-line limit. The file now holds four jobs: companion file definitions (FLUX and MOSS), the family presets, the per-family parameter schemas and the hardware requirements (`FAMILY_REQUIREMENTS`, `FamilyRequirement`).

## What a fix must achieve
The file is split so each part has one job that can be said in one line (for example the companion definitions and the hardware requirements in their own files), with the existing imports still resolving and no behaviour change.

## Done when
- [x] Each resulting file has one job and is at most 300 lines; `npm run check` passes
- [x] The expected-failure mark on "stays within the 300-line limit" (`src/local-image-engine/family-presets-size.test.ts`) is removed, and the test passes.

## Proof (worker 14)
- Split by job, no behaviour change (same definitions moved verbatim): `family-companions.ts` (companion file definitions, 167 lines), `family-presets.ts` (family presets + SD_FAMILIES, 56), `family-param-schemas.ts` (per-family parameter schemas + sampler/scheduler lists, 66), `family-requirements.ts` (hardware floors, 51). Importers point at the file that owns each name (fit-size, sdimage-preflight, model-library-handlers, index, model-registry, two tests); no re-exports.
- `family-presets-size.test.ts`: mark removed, now covers all four files; passes.
- `npm run check` at the T79 commit: PASS (types 24/8 = baseline, 7270 passed + 39 skipped, 0 expected-fail, deps 0 serious / 19 allowlisted / 0 stale, secrets 0, smoke PASS). Log .vidtsx-temp/release-1.5.3/review14/check-w14-t79.log.
