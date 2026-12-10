# T139: No automated accessibility scan runs in the check

Milestone: M6 · Type: fix · Depends on: none · Seriousness: medium

## What is wrong
Found by worker 57 (review T41, "Rules every change follows" across the whole release). The Accessibility rule asks that "an automated accessibility scan reports no serious problems". Nothing in `npm run check` runs one: no scanner (axe-core or @axe-core/playwright) is in package.json, and no app test scans a screen. Reviews T12, T35 and T40 each noted "no automated accessibility scanner" without filing it, and checked contrast, labels and keyboard by hand-written scripts instead. A serious problem on a release screen (an unnamed button, a field without a label, low contrast) can reach 1.6.0 unseen.

What one scan showed (worker 57 ran axe-core 4.x by hand in the packaged build, 1440x900, serious and critical only, visible elements): the release's own rows and the Queue screen with the approval prompt had none. Older code did: the sidebar's labels (Home, Studio, TSX, ...) are 3.17:1 (text-dim #596074 on #08090c, 10px), and older Settings rows have unnamed fields: the Render timeout input (RenderTimeoutRow, w-[80px]), four checkboxes (one is the news toggle), six selects (two are data-export-default-resolution / -quality) and one icon button with no name. These are outside this release's new code, so the fix lists them with a reason or fixes them; they must not make the scan useless.

## What a fix must achieve
The check runs an automated accessibility scan (for example @axe-core/playwright, exact version pinned) over the screens this release built or changed: the Queue screen (empty, with jobs, with the command approval prompt shown), Settings > Render queue, Background and Outside access, at 1440x900. The test fails on any serious or critical violation in what is visible. Any violations it finds are fixed or, if old code outside this release, listed by rule id with a reason.

## Done when
- [x] An app test in the check scans the release screens and fails on serious or critical violations
- [x] The scan passes on the release screens
- [x] The expected-failure mark on "an accessibility scanner is installed and an app test runs it on the release screens" (scripts/check/review-t41-a11y-scan.test.ts) is removed, and the test passes.

## Done (worker 59)
- `@axe-core/playwright` 4.14.1 (pinned, dev). `e2e/a11y-scan.spec.ts` runs axe (legacy mode: an Electron window cannot open the helper page) at 1440x900 over the Queue screen empty, with a rendering + a waiting job, and with the command approval prompt, and over Settings (Render queue, Background, Outside access; the whole visible modal is scanned). It fails on any serious or critical violation; the first test also plants an unlabelled field and faint text and checks both are reported.
- Nothing is excluded. What the first scan found was fixed: sidebar labels, status bar labels, the empty-state line and the Queue row's label line / waiting and cancelled status used text-dim (3.0-3.2:1) and now use text-muted (5.0-5.4:1); old Settings fields got labels (render timeout, CPU / GPU backend / hardware encoding / Studio export / export resolution / export quality / library search selects, crash reports / news / GPU proxy encoder / auto-download / beta checkboxes); the shared Modal's close button is named "Close"; Start now's name is "Start now: <file>" (the visible text first, axe label-content-name-mismatch).
