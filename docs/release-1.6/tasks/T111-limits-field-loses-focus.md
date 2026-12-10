# T111: Enter in a Settings > Render queue field throws keyboard focus away

Milestone: M3 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by review T21 (worker 34, 2026-12-08), in the built app. In Settings > Render queue ("Renders at once", "Stills at once", "Cores to leave free", "Free space to keep (GB)"), pressing Enter saves the field and disables all four inputs while the save runs (`RenderQueueLimitsRow.tsx`, `disabled={saving}`). Disabling the focused input drops focus to the page body, after a refused value as well as a saved one. A keyboard-only user has to Tab from the top of the dialog to get back, and a screen reader is not pointed at the field the message is about. The refusal message also is not tied to its field (no `aria-invalid` / `aria-describedby`), so it is not read with the field. The rule: every page works by keyboard alone.

## What a fix must achieve
After Enter, saved or refused, keyboard focus stays on the field that was saved (for example: make the inputs read-only instead of disabled while saving, or put focus back afterwards). A refused field is marked invalid and points at its message.

## Done when
- [x] Enter with a good and with a bad value leaves focus on that field; the refused field has `aria-invalid="true"` and is described by the message.
- [x] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "T111: Enter in a Settings > Render queue field keeps keyboard focus on that field, saved or refused" (`e2e/review-t21-screens.spec.ts`) is removed, and the test passes.
