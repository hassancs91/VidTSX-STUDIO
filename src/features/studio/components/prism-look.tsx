// Prism look (2.0 restyle) for Studio: the class decisions its project list,
// editor toolbar, panes, Inspector and dialogs share, in one place.
//
// A .tsx file on purpose: global.css only scans .tsx files under src/features
// for class names, so a .ts file here would not get its classes generated.
//
// Text sizes are never in here: they stay on the element, as before.
//
// Nothing in here goes on a timeline clip or inside a timeline lane. Those
// exist in the hundreds and are drawn without transitions or shadows on
// purpose (plan section 3 rule 6, section 10).

// The mockup draws the projects folder as a mono chip beside the "Studio"
// title. `false` puts it back on the right, before Import, where it was.
export const PATH_BESIDE_TITLE = true;

export const LOOK = {
  // 40 px toolbar at the top of the project list and of the editor
  screenTitle: 'font-display font-medium tracking-[-0.01em] text-text-primary',
  // The projects-folder chip and the "1920×1080 · 30 fps" chip: mono, outlined
  metaChip: 'font-mono text-text-muted border border-border-input',
  toolbarLink:
    'rounded-[8px] text-text-secondary hover:bg-app-hover hover:text-text-primary transition-colors',

  // Section heading inside a pane or a long dialog ("CLIP", "REVIEW CUTS"):
  // mono capitals, spaced
  sectionLabel: 'font-mono uppercase tracking-[0.14em] text-text-dim',
  // The label above a field in a dialog: sentence case, as the Export dialog
  // is drawn (it was small capitals: 'uppercase tracking-wider text-text-muted')
  fieldLabel: 'text-text-muted',

  // Chosen option in a segmented row, a chip row or a pane tab: a lighter
  // block and primary text. No gradient, no cyan tint.
  chosen: 'bg-app-active text-text-primary font-semibold',
  // A card picked from a set of cards (a format, a render engine, a preset):
  // the cyan edge plus the fringe, as the Export dialog is drawn
  cardChosen: 'border-accent shadow-fringe',
  cardIdle: 'border-border-input hover:border-border-hover hover:bg-app-raise',

  // Small kind chips ("cutaway", "overlay", "title", "retake", "pause"): a
  // low tint of one hue with the hue as text. Cyan is kept for "in progress",
  // so no kind uses it.
  chipLilac: 'bg-accent-lilac/15 text-accent-lilac',
  chipBlue: 'bg-accent-blue/15 text-accent-blue',
  chipAmber: 'bg-accent-amber/15 text-accent-amber',
  chipMint: 'bg-accent-green/15 text-accent-green',
  chipRed: 'bg-accent-red/15 text-accent-red',
  // A count beside a name ("3 clips")
  chipNeutral: 'bg-app-active text-text-secondary',

  // Fields drawn by hand: on app-deep with an 8 px radius, like the shared
  // TextInput and Select
  field:
    'bg-app-deep border border-border-input rounded-[8px] text-text-primary outline-none focus:border-accent placeholder:text-text-dim',

  // A card inside a pane (a form, a proposal, a report)
  paneCard: 'rounded-[10px] border border-border bg-app-surface',

  // The Inspector's "Review …" blocks (proposed cuts, shots, inserts): a card
  // with a faint amber edge and tint, as the mockup draws Review cuts. The
  // card reaches 8 px into the pane's 12 px of padding on each side (`-mx-2`)
  // and gives those 8 px back as its own padding, so what is inside stays as
  // wide as it was before the card existed (2 px less, the card's edge): no
  // row text or button row is newly cut or wrapped. '' takes the card away.
  reviewCard: '-mx-2 rounded-[10px] border border-accent-amber/30 bg-accent-amber/[0.05] p-2',
  // A list of rows inside a pane (proposed items, QA spots)
  paneList: 'flex flex-col rounded-[8px] overflow-hidden border border-border-input bg-app-deep',
  // A text link inside a pane
  link: 'text-accent hover:underline',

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
  // Small floating things (a context menu, a confirm chip on a card)
  float: 'bg-app-surface border border-border-hover rounded-[10px] shadow-float',


  // Keyboard focus ring drawn inside the control: for a button that sits flush
  // (4 px or less) inside a parent that clips or scrolls, where the global ring
  // (2 px wide, 2 px away) would be cut
  focusInset: 'focus-visible:-outline-offset-2',
} as const;
