// Prism look (2.0 restyle) for a generator screen: the class decisions its
// toolbar, settings panel, gallery, dialogs and lightbox share, in one place.
//
// The SAME file, byte for byte, lives in image-studio, video-studio,
// threed-studio and transcription: feature modules may not import each other.
// Change all four the same way (a diff between any two must print nothing).
//
// A .tsx file on purpose: global.css only scans .tsx files under src/features
// for class names, so a .ts file here would not get its classes generated.
//
// Text sizes are never in here: they stay on the element, as before.

// Plan section 9, item 6: the screen's main button is pinned to the bottom of
// the settings panel and the settings scroll above it. `false` makes the whole
// panel scroll, button included: the layout Images, Videos and Transcribe had
// before the restyle (3D Studio was pinned already).
const PIN_MAIN_ACTION = true;

export const LOOK = {
  // Toolbar (40 px row at the top of the screen)
  screenTitle: 'font-display font-medium tracking-[-0.01em] text-text-primary',
  crumbRoot: 'text-text-muted hover:text-text-primary transition-colors',
  crumbSlash: 'text-text-dim',
  crumbName: 'font-display font-medium tracking-[-0.01em] text-text-primary',
  toolbarMeta: 'text-text-muted',
  toolbarButton:
    'rounded-[8px] border border-border-hover text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors',
  toolbarButtonOn:
    'rounded-[8px] border border-border-hover bg-app-active text-text-primary font-semibold transition-colors',
  toolbarIconButton:
    'rounded-[8px] text-text-secondary hover:text-text-primary hover:bg-app-hover transition-colors',
  toolbarField: 'rounded-[8px] bg-app-base border border-border-input focus:outline-none focus:border-accent',

  // Settings panel: what scrolls, and the footer that holds the main button.
  // `*:shrink-0`: the scrolling body is often a flex column, and a child that
  // scrolls itself (a list with a max height) would be squeezed to nothing
  // before the body starts to scroll.
  pinRoot: PIN_MAIN_ACTION ? 'flex flex-col overflow-hidden' : 'flex flex-col overflow-auto',
  pinScroll: PIN_MAIN_ACTION ? 'flex-1 min-h-0 overflow-auto *:shrink-0' : 'flex-1',
  panelFoot: 'shrink-0 border-t border-border',
  // Image Studio's Bulk mode: a panel of its own inside the settings panel.
  // Pinned, it reaches the panel's edges (the host's 12 px padding is taken
  // back) so its footer lines up with the other modes' footer.
  bulkHost: PIN_MAIN_ACTION ? 'flex-1 min-h-0 overflow-hidden' : 'flex-1',
  bulkRoot: PIN_MAIN_ACTION ? 'flex flex-col flex-1 min-h-0 -mx-3 -mb-3' : 'flex flex-col h-full flex-1 overflow-auto',
  bulkScroll: PIN_MAIN_ACTION ? 'flex-1 min-h-0 overflow-auto px-6 py-3 *:shrink-0' : 'flex-1 p-3',
  bulkFoot: 'shrink-0 p-3 border-t border-border',

  // Settings panel: parts
  label: 'text-text-muted',
  // Mode tabs: the chosen one is the only place the fringe goes on these screens
  modeTab: 'rounded-[8px] border transition-colors',
  modeTabOn: 'bg-app-active text-text-primary font-semibold border-border-hover shadow-fringe',
  modeTabOff:
    'bg-app-base text-text-muted font-medium border-border-input hover:border-border-hover hover:text-text-secondary',
  // Chips (Preset, Style, Parallel): the chosen one goes quiet, no accent tint
  chip: 'rounded-[7px] border transition-colors',
  chipOn: 'bg-app-active text-text-primary font-semibold border-border-hover',
  chipOff:
    'bg-app-base text-text-muted font-medium border-border-input hover:border-border-hover hover:text-text-secondary',
  // Segmented row (Aspect Ratio, Images, Quality, Engine): one joined control
  seg: 'flex rounded-[8px] overflow-hidden border border-border-input bg-app-base',
  // The row clips its buttons (`overflow-hidden`), so their keyboard focus ring
  // is drawn inside the button instead of 4 px outside it
  segItem: 'border-r border-border last:border-r-0 transition-colors focus-visible:-outline-offset-2',
  segOn: 'bg-app-active text-text-primary font-semibold',
  segOff: 'text-text-muted font-medium hover:bg-app-hover hover:text-text-secondary',
  // Inputs sit on app-deep with an 8 px radius, like the shared TextInput and Select
  field:
    'bg-app-deep border border-border-input rounded-[8px] text-text-primary outline-none focus:border-accent placeholder:text-text-dim',
  textarea:
    'bg-app-deep border border-border-input rounded-[10px] text-text-primary outline-none focus:border-accent placeholder:text-text-dim',
  dropZone: 'border border-dashed border-border-hover rounded-[12px] transition-colors',
  dropZoneHover: 'cursor-pointer hover:border-text-dim hover:bg-app-raise',
  // The line under the main button. Mono, as drawn; it may take two lines at
  // the narrowest panel width, so it is balanced instead of leaving one word.
  footHint: 'font-mono text-text-dim text-center text-balance',
  // Notices
  noteError: 'text-accent-red bg-accent-red/[0.07] border border-accent-red/25 rounded-[8px]',
  noteWarn: 'bg-accent-amber/[0.07] border border-accent-amber/25 rounded-[8px]',
  // A row in a list (recent transcriptions): the chosen one gets the fringe
  listRow: 'rounded-[8px] transition-colors',
  listRowOn: 'bg-app-hover shadow-fringe',
  listRowOff: 'hover:bg-app-hover',

  // Buttons drawn by hand (same looks as the shared Button's variants)
  btnHero:
    'rounded-[8px] bg-spectrum text-on-accent font-bold hover:brightness-110 transition-[filter] disabled:opacity-40 disabled:hover:brightness-100',
  btnQuiet:
    'rounded-[8px] bg-app-hover text-text-primary font-semibold ring-1 ring-inset ring-border-hover hover:bg-app-active transition-colors',
  btnGhost:
    'rounded-[8px] text-text-secondary ring-1 ring-inset ring-border-hover hover:bg-app-hover hover:text-text-primary transition-colors',
  btnText: 'rounded-[8px] text-text-muted hover:bg-app-hover hover:text-text-primary transition-colors',
  // One delete style (decision D11): outlined red, never a spectrum fill
  btnDanger:
    'rounded-[8px] text-accent-red font-semibold ring-1 ring-inset ring-accent-red/45 hover:bg-accent-red/10 transition-colors',

  // Dialogs drawn by hand: the shared Modal's look, applied in place
  scrim: 'bg-scrim backdrop-blur-[3px]',
  dialog: 'bg-app-surface border border-border-hover rounded-[14px] shadow-dialog',
  dialogTitle: 'font-display font-semibold tracking-[-0.01em] text-text-primary',
  // A media lightbox keeps black behind the media
  lightboxScrim: 'bg-black/80 backdrop-blur-[3px]',
  // Small floating things (a status card, a menu)
  float: 'bg-app-surface border border-border-hover rounded-[10px] shadow-float',

  // Gallery
  tile: 'rounded-[10px]',
  card: 'rounded-[10px] border',
  cardIdle: 'border-border bg-app-surface hover:border-border-hover hover:bg-app-raise',
  cardDrop: 'border-accent bg-accent/10',
  // A generating tile: flat, dashed edge, a thin spectrum line along the bottom
  pending: 'rounded-[10px] bg-app-surface border border-dashed border-border-hover',
  pendingLine: 'absolute inset-x-0 bottom-0 h-[2px] bg-spectrum',
  // The red hover of a delete button that sits on media
  mediaDeleteHover: 'hover:bg-accent-red hover:text-on-accent',
  // Keyboard focus ring drawn inside the control: for a button that sits flush
  // (4 px or less) inside a parent that clips or scrolls, where the global ring
  // (2 px wide, 2 px away) would be cut
  focusInset: 'focus-visible:-outline-offset-2',
} as const;
