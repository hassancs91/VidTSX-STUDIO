// Settings > Background (release-1.6 step 4): how the app keeps running
// without its window.

export interface BackgroundSettings {
  /** Closing the window hides the app in the tray instead of quitting (off by default, D4). */
  closeToTray: boolean;
  /** Start the installed app when the user signs in to Windows (off by default, T25). */
  startWithWindows: boolean;
  /** A start by Windows sits in the tray with no window (off; only with startWithWindows). */
  startMinimized: boolean;
}

export interface BackgroundSettingsResponse {
  success: boolean;
  settings?: BackgroundSettings;
  /** False in a development copy: Start with Windows is saved but registers nothing. */
  canStartWithWindows?: boolean;
  error?: string;
}

/** One or more fields to change; main checks every value. */
export type BackgroundSettingsSetRequest = Partial<BackgroundSettings>;

/** The page's own window.close() (T143): the close goes through the same
 *  close-to-tray and quit-question decision as the window's X. */
export interface BackgroundWindowCloseResponse {
  success: boolean;
  error?: string;
}
