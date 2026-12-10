# T81: On a machine below MOSS-Image's floors, the card hides why and still offers the download

Milestone: M1 · Type: fix · Depends on: T05 · Seriousness: low-medium (Screens and Accessibility rules; a user can download 9.4 GB that will only be refused)

## What is wrong
Found by review T05 (worker 12, code read of the catalogue + the real app's AI Models screen). T04 made MOSS-Image's 6 GB GPU / 16 GB RAM floors hard: below them the fit verdict becomes `wont-fit` with the reason "MOSS-Image can't run on this computer: it needs ...". On the AI Models screen that verdict renders only as the badge "Too big" (`fitBadgeView` in `src/features/ai-models/services/model-row-labels.ts`); the reason that names what is missing is the badge's `title`, a hover tooltip that keyboard and touch users never see. "Too big" is also wrong when only the RAM is short. The catalogue row (`src/features/ai-models/components/local/CatalogModelRow.tsx`) keeps its Download button live whatever the verdict, so the user can fetch the model and its companions (about 9.4 GB) and learn at Generate that it is refused; once installed, the row says "Ready" and offers "Use".

## What a fix must achieve
On a refused machine the card shows the refusal reason as visible text (what is missing), and the download either is not offered or asks for confirmation that names the refusal. The installed row of a refused model does not say "Ready" without the reason. Machines that meet the floors see no change.

## Done when
- [ ] A refused card shows the "can't run on this computer" reason as visible text, reachable by keyboard and read by a screen reader
- [ ] Download on a refused card is not offered, or asks first and names the refusal
- [ ] Opened in the real app with the hardware forced below the floor (a test hook or the GPU machine), at 1440x900 and 960x600
- [ ] The expected-failure mark on "shows the \"can't run on this computer\" reason as visible text, not only as a tooltip" (`src/features/ai-models/services/model-row-labels-review.test.ts`) is removed, and the test passes.
