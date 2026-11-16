/**
 * Look of the small action buttons on AI Models list rows (Prism, batch 5
 * mockup `.btns` / `.btns.go`): the row's main action (Use, Download, Install,
 * Load, Set up) is a quiet solid button, the rest are outlined, a delete
 * confirm is outlined red. Size classes (height, padding, text size) stay on
 * each button; this is the one place to change the look.
 */
export const ROW_BUTTON = {
  main: 'rounded-[8px] border border-border-hover bg-app-hover font-semibold text-text-primary transition-colors hover:bg-app-active',
  outline:
    'rounded-[8px] border border-border-hover text-text-secondary transition-colors hover:bg-app-hover hover:text-text-primary',
  remove:
    'rounded-[8px] border border-border-hover text-text-secondary transition-colors hover:border-accent-red/45 hover:bg-accent-red/10 hover:text-accent-red',
  confirmRemove:
    'rounded-[8px] border border-accent-red/45 font-semibold text-accent-red transition-colors hover:bg-accent-red/10',
  disabled: 'rounded-[8px] border border-border text-text-dim cursor-not-allowed',
} as const;
