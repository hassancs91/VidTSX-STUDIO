// The pack import dialog draws its own scrim and box (not the shared Modal),
// so it carries its own Escape rule: Escape closes it the way Cancel does,
// except while an install is running — the install's result still has to
// reach the toast and the panels.

/** True when this key press should close the import dialog. */
export function escapeClosesImportPack(key: string, installing: boolean): boolean {
  return key === 'Escape' && !installing;
}
