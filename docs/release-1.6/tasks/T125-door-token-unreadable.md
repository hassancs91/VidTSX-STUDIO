# T125: The shown door token is black on the dark surface

Milestone: M5 · Type: fix · Depends on: none · Seriousness: low-medium

## What is wrong
Found by review T35 (worker 46, 2026-12-08) on 4a3e1e20, in the built app at 1440×900 and 800×600. After Show, Settings > Outside access draws the token in a `<code>` with no text colour (`OutsideAccessRow.tsx`): computed colour rgb(0,0,0) on rgb(17,19,25), a contrast of about 1.1:1. The one value the user came to read is nearly invisible (WCAG AA asks 4.5:1). The rest of the row (port, buttons, busy-port error) fits and reads fine at both sizes.

## What a fix must achieve
The shown token uses the theme's primary text colour (or another token colour with at least 4.5:1 on its background) in both window sizes.

## Done when
- [x] The token is readable after Show (contrast at least 4.5:1).
- [ ] `npm run check` passes every step except the dependency scan's known T93 tar ids.
- [x] The expected-failure mark on "the shown door token is readable (contrast at least 4.5:1)" (`e2e/door-token-contrast.spec.ts`) is removed, and the test passes.

## Done (worker 47, 2026-12-08)
- The shown token's `<code>` now uses `text-text-primary` (the theme's primary text colour). `e2e/door-token-contrast.spec.ts` passes without its expected-failure mark (contrast measured from computed colours in the built app).
