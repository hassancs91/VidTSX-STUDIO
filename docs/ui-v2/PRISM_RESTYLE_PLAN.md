# VidTSX 2.0 restyle: "Prism" (calm version)

Status on 2026-11-16: planned and mocked up. Nothing is built.

This document is the specification for restyling the whole app for 2.0. It is a
look change only. No feature, behaviour, data flow or wording changes unless
this document says so.

## 1. What was decided

- **Direction: Prism, calm version.** Hasan picked Prism from six directions,
  then asked for a more minimal treatment after the first mockup ("a bit
  messy"). The calm version is the approved one.
- **Calm Prism in one paragraph.** Flat near-black surfaces with a slight cool
  cast. No glows, light leaks or gradient tiles behind content. One gradient,
  the *spectrum* (cyan to lilac to pink), used only on the one main button of a
  view and on progress. One signature, the *fringe* (a 1 px pink edge on the
  left and a 1 px cyan edge on the right), used only on the selected thing.
  Hover is a slightly lighter surface and border, nothing more.
- **Flows gets a new connection effect** (section 7).

## 2. The mockups are the visual truth

Open these in a browser. They are drawn at real pixel sizes with the real
control labels. Project names, numbers and a few descriptions in them are
examples.

| File in `docs/ui-v2/mockups/` | Screens |
|---|---|
| `batch-1-home-tsx-creator.html` | Home, TSX Creator (project, building, templates) |
| `batch-2-studio.html` | Studio editor, Inspector, Export dialog, project list |
| `batch-3-flows-agents.html` | Flows (edit, run, list), Agents (gallery, at work) |
| `batch-4-images-videos-3d-transcribe.html` | Images, Videos, 3D, Transcribe |
| `batch-5-assets-tools-ai-queue-settings.html` | Assets, Tools, AI Models, Render Queue, Settings, splash |
| `00-six-directions-and-connection-effect.html` | The connection effect, live (choose the Prism tab) |

Each batch page ends with three lists: what changes, what stays, where the care
goes. Those lists are part of this specification.

Caveats when reading the mockups:

- `batch-1` was written before the calm pass and carries a block of CSS
  overrides at the end of its `<style>` (marked "calm pass"). The overrides
  win. Read the rendered page, not the early rules.
- `00-six-directions…` shows the first, louder Prism. Use it for the connection
  effect's timing and shapes only, not for surfaces or glows.
- The published copies are private artifacts on Hasan's account:
  batch 1 `https://claude.ai/artifact/4pDFuyijXSWBFqQaqH89dw`,
  batch 2 `https://claude.ai/artifact/E8ftAU32isZgvFkuUkDGS3`,
  batch 3 `https://claude.ai/artifact/6dzG5mjiuYNyDdspR25tGB`,
  batch 4 `https://claude.ai/artifact/2HYVLSFU2Ef3C2sShxshDx`,
  batch 5 `https://claude.ai/artifact/LEqMuMcAaSZ1tbPoe861q9`,
  directions `https://claude.ai/artifact/YV7vAgjA24VJiAJ9GDncDi`.

## 3. Rules for every screen

1. **Token names stay; values change.** `src/renderer/styles/global.css`
   defines the tokens. About 4,800 places read them (4,200 token classes such
   as `bg-app-surface`, 600 `var(--color-*)`), so changing the values recolors
   most of the app at once. New tokens may be added. No existing token is
   renamed or removed.
2. **Only the look layer is edited.** Class names, inline styles, the shared
   visual components. Do not edit hooks, services, contexts, IPC, `src/main`
   logic, or types. If a restyle seems to need a logic change, stop and report
   it instead.
3. **Every test hook stays.** All `data-*` attributes, `role`, `aria-*`,
   `title` text and keyboard shortcuts keep their names and values. The
   automated UI drivers and unit tests depend on them.
4. **The skeleton keeps its sizes.** Sidebar 67 px, toolbars 40 px, status bar
   48 px, panel widths and their resize limits, row heights, and the current
   text sizes (9 to 14 px literals in class names). Do not change text sizes.
5. **Wording stays.** Labels, tooltips, empty states and messages are not
   rewritten.
6. **No heavy effects.** Surfaces are flat color. Real `backdrop-filter` blur
   is allowed only on small floating elements (menus, the modal scrim, toasts).
   Nothing new may animate continuously, and nothing may sit on top of a video
   preview.
7. **User content is never recolored.** Previews, images, videos, 3D models,
   compositions, transcripts, the Thumbnail Tester's YouTube mock, and brand
   palettes are drawn as today. Overlays that sit on media (dark fades, play
   buttons) stay black and white on purpose.
8. **Project rules still apply.** `CLAUDE.md`: feature modules do not import
   each other, files stay near 300 lines, named exports, no `any`.

## 4. Tokens

Existing names, new values:

| Token | Today | Calm Prism | Used for |
|---|---|---|---|
| `--color-app-deep` | `#131316` | `#08090c` | Sidebar, status bar, side panes, timeline |
| `--color-app-base` | `#1a1a1e` | `#0c0d12` | Screen background |
| `--color-app-surface` | `#222226` | `#111319` | Panels, cards, toolbars |
| `--color-app-hover` | `#2a2a2e` | `#1a1d27` | Hover |
| `--color-app-active` | `#2a2a30` | `#212532` | Selected, chosen option |
| `--color-app-player` | `#0d0d0f` | `#050608` | Behind video |
| `--color-border` | `#2a2a2e` | `#1b1e29` | Lines between panels |
| `--color-border-hover` | `#3a3a3e` | `#363b4d` | Stronger edges, outlined buttons |
| `--color-border-input` | `#333333` | `#262a38` | Inputs |
| `--color-text-primary` | `#e0e0e0` | `#eceef6` | Headings, main text |
| `--color-text-secondary` | `#bbbbbb` | `#b3b8c9` | Body text |
| `--color-text-muted` | `#999999` | `#7e8499` | Labels |
| `--color-text-dim` | `#666666` | `#596074` | Placeholders, meta |
| `--color-text-ghost` | `#555555` | `#454b5e` | Faintest hints |
| `--color-accent` | `#7F77DD` | `#7df0ff` | Focus, links, active marks, in-progress |
| `--color-accent-light` | `#c8b4ff` | `#7df0ff` | Active icon and text tint (see note) |
| `--color-accent-green` | `#5DCAA5` | `#6ee7b7` | Good, done |
| `--color-accent-amber` | `#EF9F27` | `#ffb86b` | Caution |
| `--color-accent-red` | `#F09595` | `#ff6d8a` | Stop, errors, delete |
| `--color-accent-blue` | `#85B7EB` | `#7cc8ff` | Info |
| `--color-status-error` | `#ef4444` | `#ff5c7a` | |
| `--color-status-success` | `#10b981` | `#6ee7b7` | |

New tokens:

| Token | Value | Used for |
|---|---|---|
| `--color-accent-lilac` | `#b79cff` | Lilac where a second hue is needed (TSX clips, folder icons) |
| `--color-accent-pink` | `#ff7ad9` | Third spectrum stop |
| `--color-on-accent` | `#061018` | Text and icons on a bright cyan or spectrum fill |
| `--color-app-raise` | `#15171f` | A card's hover surface |
| `--gradient-spectrum` | `linear-gradient(100deg, #7df0ff, #b79cff 55%, #ff7ad9)` | The one main button of a view; progress fills |
| `--shadow-fringe` | `-1px 0 0 rgba(255,122,217,.6), 1px 0 0 rgba(125,240,255,.7)` | The selected thing only |
| `--font-display`, `--font-body`, `--font-mono` | see section 5 | |

Also define the two tokens that code already uses but that do not exist:
`--color-app-card` and `--color-app-border` (used in
`ContentSafetyContent.tsx`; today those cards have no background or border), and
`--color-accent-green-bg` (used as a `var()` with a fallback in
`BrandsDialog.tsx`).

Note on `accent-light`: it marks active items in about 160 places
(`text-accent-light`). The mockups draw active items in cyan, so it takes the
cyan value. Use `--color-accent-lilac` where lilac is wanted.

Data-type colors for Flows (same nine types as `DATA_TYPE_COLOR`): text
`#7cc8ff`, image `#b79cff`, images `#ff8fc4`, video `#5eead4`, videos `#4fd1c5`,
audio `#ffb86b`, composition `#ff9d6b`, transcript `#67e8f9`, number `#8f98ad`.

Studio clip colors by kind (same five kinds as `KIND_STYLE`), each as a low
alpha fill with a stronger border: video indigo `#7c8aff`, tsx lilac `#b79cff`,
audio and sfx mint `#6ee7b7`, image amber `#ffb86b`, caption pink `#ff7ad9`.
Playhead stays red. Proposed cuts stay amber stripes. The in/out range and the
marquee move from purple tint to a faint cyan tint.

## 5. Type

- Display (screen titles, dialog titles, large status lines): **Bricolage
  Grotesque**. Body: **Instrument Sans**. Numbers, timecode, paths, meta:
  **Martian Mono**. All three are under the SIL Open Font License.
- Fonts ship inside the app (woff2 files plus `@font-face`), never from a CDN.
  The app must look right offline. `D:/repos/coolify-ai-admin/src/renderer/styles/fonts.css`
  is a working example of the pattern.
- The body font is set today in `src/renderer/index.html` (a system stack).
  There are no font tokens yet. Add them and keep the system stack as the
  fallback.
- Text sizes do not change (rule 4). If the new body font makes a label clip or
  wrap where it did not before, fix that spot; do not rescale the app.

## 6. Buttons, badges, dialogs

- **One hero per view.** The spectrum fill goes on the single main action of a
  screen or dialog: Build (TSX Creator), Export and New Project (Studio), Run
  and New Flow (Flows), Send (chat composers), Generate / Generate Video /
  Generate 3D model / Transcribe, Import (Assets), and a dialog's confirm
  button. A dialog counts as its own view.
- `Button` today has `primary` (purple fill, white text) and `secondary`. Give
  it a hero treatment for the cases above and make ordinary `primary` a quiet
  solid button (`app-hover` surface, primary text, `border-hover` edge). Decide
  the API in Foundation and apply it consistently; every existing
  `variant="primary"` is reviewed once to decide which it is.
- **White on accent is the main trap.** `bg-accent` appears about 226 times and
  `text-white` about 142 times. A solid cyan fill with white text is
  unreadable. Foundation must find every solid `bg-accent` fill (not the
  `bg-accent/NN` tints) and give it `--color-on-accent` text or move it to a
  quiet style, so that no screen is left with white-on-cyan between batches.
- **Chosen option** in segmented rows, chips and tabs: `app-active` surface,
  primary text, weight 600. No gradient. Only a top-level mode tab or the
  selected list item also gets the fringe.
- **One badge set:** mint good, amber caution, red stop, cyan in progress, plain
  outline neutral. `Badge.tsx`, `StatusBadge.tsx` (its `info` uses raw
  `blue-500`), `CapabilityBadge.tsx`, `TrustBadge.tsx` and the fit/tier chips
  are brought onto it.
- **Dialogs:** dark scrim with a light blur, flat `app-surface` panel, 14 px
  radius, display-font title. The shared `Modal` already has this shape. The
  hand-rolled ones (five on Assets, three on AI Models, several lightboxes) get
  the same look applied in place; none is rebuilt.
- **Danger:** `bg-red-600` / `hover:bg-red-700` delete buttons in Images and
  Videos move to the red token.

## 7. The Flows connection effect

Today `FlowCanvas.tsx` passes no `connectionLineComponent`, `edgeTypes`,
`defaultEdgeOptions` or `connectionRadius`, so edges are the library default.
The effect is added as a layer on React Flow 11 and can be switched off to get
today's behaviour back.

Five beats, from `00-six-directions-and-connection-effect.html`, Prism tab:

1. **Reach.** While dragging, inputs that accept the wire breathe; others dim.
2. **Arc.** Within 90 px (`connectionRadius`), the wire bends toward the port
   and an arc jumps the gap (cyan core with pink and blue offset copies,
   redrawn about every 45 ms); the port's ring lights.
3. **Snap.** On release the wire springs onto the port, about 240 ms with a
   small overshoot.
4. **Ignite.** A pulse runs source to target along the wire (about 460 ms); the
   port rings out (about 500 ms).
5. **Bump.** The target node scales up about 4 % and settles (about 600 ms),
   two short lights run around its border from the hit point (about 900 ms),
   and its status updates.

Wrong type: no magnet, a short red fizz at the port, the wire returns home, and
the port names what it needs.

Constraints: `isValidConnection` (which calls `isPortCompatible`) remains the
only judge of what may connect. Node size, port positions and hover tooltips do
not change. Honor `prefers-reduced-motion` (color changes only). In the calm
version the effect is the one place motion is allowed to be lively, but it must
end; nothing loops after the connection settles except the existing subtle edge
flow if kept.

## 8. Batches and file scope

| Batch | Scope | Main risks |
|---|---|---|
| **Foundation** | `global.css` tokens, fonts, `src/shared/components/*`, shell (`Sidebar`, `StatusBar`, `TitleBar`, `EmptyState`, `Toast`), `Modal`, the white-on-accent audit across the app | Everything depends on it. Done by one agent, alone, first. |
| **1** | `src/features/home`, `src/features/motion` | Sticky Build footer; build panel |
| **2** | `src/features/studio` | 79 hard-coded colors in 25 files; timeline performance; see note |
| **3** | `src/features/flows`, `src/features/agents`, `src/renderer/components/{agents,agent-chat,artifact-viewers,flows,interactions,memory}` | 37 hard-coded colors in Flows; the connection effect; unstyled `<Controls>` and `<MiniMap>` |
| **4** | `src/features/{image-studio,video-studio,threed-studio,transcription}`, `src/renderer/components/fields` | Images and Videos hold forked copies of folder card, breadcrumb, lightbox and delete dialogs: edit both the same way |
| **5** | `src/features/{asset-library,tools,ai-models,render-queue,workspace,editor,player}`, `src/renderer/components/SettingsModal`, `AiUsage*.tsx`, `src/main/splash-html.ts`, the loading screen in `src/renderer/index.html` | Splash and loading screen do not read tokens (14 colors, edited by hand); native `<select>` in Settings; chart palette |

After Foundation, the shared components and `global.css` are frozen. A batch
that needs a change there reports it to the orchestrator, who makes it once.
That is what allows batches 1 to 5 to run side by side: feature folders do not
import each other.

Hard-coded colors that a token change will not reach (move each onto a token):

- **Studio:** `timeline/TimelineClip.tsx` `KIND_STYLE` and handle colors,
  `timeline/CutRegionLayer.tsx` stripes and badges, `timeline/ClipWaveform.tsx`
  canvas fill, marquee in `TimelinePanel.tsx`, in/out tint in
  `TimelineRuler.tsx`, `TimelineLanes.tsx`, `TransitionJoins.tsx`,
  `CaptionsPanel.tsx` preview background, `ShotErrorBoundary.tsx`, and `var()`
  fallbacks that disagree with the tokens in about ten card components.
- **Flows:** `services/node-style.ts` (`DATA_TYPE_COLOR`, `CATEGORY_FILL`),
  `services/render-graph-thumbnail.ts`, `CustomNode.tsx`, `FlowCanvas.tsx`
  (`Background`, `MiniMap`), `FlowEditor.tsx`, `FlowProposalOverlay.tsx`.
- **Agents:** `AgentCard.tsx`, `AgentGallery.tsx`, `TrustBadge.tsx`, two dialogs.
- **Shared:** `Badge.tsx`, `ProjectPoster.tsx` (`DEFAULT_POSTER_PALETTE`),
  `GlbViewer.tsx` (`BG`, grid), `Toast.tsx` shadow.
- **Others:** `AiUsageChart.tsx` `LINE_COLORS`, `CapabilityBadge.tsx`,
  `ToolsHubScreen.tsx` flow pill, `render-queue` note and error boxes,
  `TranscriptionScreen.tsx` amber and red notices, `TranscriptViewer.tsx` row
  divider, `StatusBar.tsx` sparkline colors.
- Raw Tailwind palette classes (`emerald-400`, `amber-400`, `red-400`,
  `blue-500`, `pink-300`, `yellow-400`, `purple-400`) used as UI color.

Intentionally left alone: Thumbnail Tester's YouTube colors, `BrandForm.tsx`
default palette, transition demo scene palettes, and black/white overlays on
media.

**Note on Studio.** On 2026-11-16 the main working tree was on branch
`end-to-end-p0` with uncommitted timeline work from another session
(`TimelinePanel`, `TimelineClip`, `TimelineRuler`, `TimelinePlayhead`,
`CutRegionLayer`, `RulerMarkers`, `useClipDrag`, `useMarqueeSelect`, new
`useScrubDrag`, `edge-autoscroll`). Batch 2 edits the same files. Do batch 2
last, and before starting it check whether that work has reached `main`. If it
has not, ask Hasan before touching the timeline files.

## 9. Per-screen decisions (defaults)

These were drawn in the mockups and offered to Hasan as choices. He had not
answered when the build started, so the drawn version is the default. Each is
cheap to flip; keep each one isolated so it can be.

1. Home: the "Home" toolbar row is dropped and the greeting is the header.
2. Home: Status sits beside Announcements on wide windows and stacks on narrow.
3. TSX Creator: the Build button is pinned to the bottom of the input panel.
4. Text sizes stay as today.
5. The duplicated Images / Videos components are not merged.
6. The four generator screens pin their main button to the bottom, like 3.
7. The logo is not recolored. All screens are restyled for 2.0.

## 10. Verifying a batch

A batch is done when all of these hold:

- `npm run check:types` is at or below the recorded baseline, and the unit
  tests for the touched features pass (`npx vitest run <paths>`; the full suite
  flakes under load, so rerun failures in isolation).
- `git diff` for the batch shows no change under `hooks/`, `services/`,
  `contexts/`, `src/main` (except `splash-html.ts` in batch 5), or
  `src/shared/ipc`, and no `data-*`, `role`, `aria-*` or `title` attribute
  added, removed or renamed.
- A search of the batch's folders for hex and `rgba(` literals returns only the
  intentional ones, each with a one-line reason.
- The screens were opened in the running app (`docs/ui-automation-cdp.md`;
  Flows: `docs/flows-ui-automation.md`) and screenshotted in every state the
  mockup shows, at 1440×900. Each screenshot was compared with the mockup by an
  agent that did not write the code.
- No text is clipped, overlapping or unreadable; nothing is white on cyan.
- Studio only: scrolling, zooming and scrubbing a long project feels the same
  as before the restyle.

## 11. Not in scope

Layout redesigns beyond section 9, new features, copy changes, larger text, a
light theme, logo changes, merging duplicated components, and refactors that
are not required to move a color onto a token.
