// Settings > Background (release-1.6 step 4): how the app keeps running
// without its window.

export interface BackgroundSettings {
  /** Closing the window hides the app in the tray instead of quitting (off by default, D4). */
  closeToTray: boolean;
}

export interface BackgroundSettingsResponse {
  success: boolean;
  settings?: BackgroundSettings;
  error?: string;
}

/** One or more fields to change; main checks every value. */
export type BackgroundSettingsSetRequest = Partial<BackgroundSettings>;
