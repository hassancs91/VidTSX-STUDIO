// What closing the main window does (T24): hide it in the tray, or close it
// (which quits the app on Windows). Pure.

export interface CloseInputs {
  /** Settings > Background "Keep running in the tray when I close the window". */
  closeToTray: boolean;
  /** The app is quitting (tray Quit, an update install, Windows shutting down). */
  quitting: boolean;
  /** The tray icon exists; without it a hidden window could never be found again. */
  trayReady: boolean;
}

export type CloseDecision = 'hide' | 'close';

export function decideClose(inputs: CloseInputs): CloseDecision {
  if (inputs.quitting || !inputs.closeToTray || !inputs.trayReady) return 'close';
  return 'hide';
}

/** The first close to the tray shows one notice; later ones do not. */
export function shouldShowTrayNotice(decision: CloseDecision, alreadyShown: boolean): boolean {
  return decision === 'hide' && !alreadyShown;
}
