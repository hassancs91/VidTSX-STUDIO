# T81: On a machine below MOSS-Image's floors, the card hides why and still offers the download

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low-medium (Screens and Accessibility rules; a user can download 9.4 GB that will only be refused)

## What is wrong
Found by review T05 (worker 12, code read of the catalogue + the real app's AI Models screen). T04 made MOSS-Image's 6 GB GPU / 16 GB RAM floors hard: below them the fit verdict becomes `wont-fit` with the reason "MOSS-Image can't run on this computer: it needs ...". On the AI Models screen that verdict renders only as the badge "Too big" (`fitBadgeView` in `src/features/ai-models/services/model-row-labels.ts`); the reason that names what is missing is the badge's `title`, a hover tooltip that keyboard and touch users never see. "Too big" is also wrong when only the RAM is short. The catalogue row (`src/features/ai-models/components/local/CatalogModelRow.tsx`) keeps its Download button live whatever the verdict, so the user can fetch the model and its companions (about 9.4 GB) and learn at Generate that it is refused; once installed, the row says "Ready" and offers "Use".

## What a fix must achieve
On a refused machine the card shows the refusal reason as visible text (what is missing), and the download either is not offered or asks for confirmation that names the refusal. The installed row of a refused model does not say "Ready" without the reason. Machines that meet the floors see no change.

## Done when
- [x] A refused card shows the "can't run on this computer" reason as visible text, reachable by keyboard and read by a screen reader
- [x] Download on a refused card is not offered, or asks first and names the refusal
- [x] Opened in the real app with the hardware forced below the floor (a test hook or the GPU machine), at 1440x900 and 960x600
- [x] The expected-failure mark on "shows the \"can't run on this computer\" reason as visible text, not only as a tooltip" (`src/features/ai-models/services/model-row-labels-review.test.ts`) is removed, and the test passes.

## Result (worker 13)
- `FitResult.refused` (set by `applyHardFloor`); `fitBadgeView` gives a refused verdict the label "Can't run here" (not "Too big", which was wrong when only RAM is short) and a `detail` = the reason.
- New `FitRefusalNote` (components/FitRefusalNote.tsx): the reason as visible red text, `role="note"`, `data-fit-refusal`. Used on the catalogue card (`CatalogModelRow`: Download and Get are not offered on a refused card) and the installed row (`InstalledModelsList`: status "Can't run here" instead of "Ready", no Use, no "Download files").
- Test hook `VIDTSX_FAKE_HARDWARE=<vramGB>,<ramGB>` (dev app only, `hardware-test-override.ts`, documented in docs/ui-automation-cdp.md).
- Tests: model-row-labels-review.test.ts T81 test passes with its mark removed; CatalogModelRow-refusal.test.ts (meets floor: Download, no note; refused: note text naming GPU + RAM, no Download/Get); hardware-test-override.test.ts.
- Real app (built, own profile, port 9373, `VIDTSX_FAKE_HARDWARE=4,8`): both MOSS catalogue cards and the installed MOSS Q4 row show the reason as text, no Download/Use, at 1440x900 and 960x600, no horizontal overflow. Screenshots: .vidtsx-temp/release-1.5.3/review13/t81-catalog-1440.png, t81-catalog-960.png, t81-installed-1440.png, t81-installed-960.png. With `16,8` the installed MOSS row reads "Fits · Ready · Use" and no note (t77-16gb-8gbram-1440.png). No generation was run.
