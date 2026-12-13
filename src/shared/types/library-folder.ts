// The library folder setting (docs/studio/LIBRARY_FOLDER_DESIGN.md): what the
// screens and the main process say to each other about it.

/** What is at a folder the user chose. */
export type LibraryFolderKind = 'missing' | 'empty' | 'library' | 'other';

/** copy: bring the current library along. use: switch to what is in the folder. */
export type LibrarySwitchMode = 'copy' | 'use';

export interface LibraryCopyEstimate {
  files: number;
  bytes: number;
  /** Links to other places; they are not copied. */
  links: number;
  /** Why the copy cannot run here, in plain words. */
  problem?: string;
}

export interface LibraryFolderCheck {
  /** The folder as it will be saved. */
  path: string;
  kind: LibraryFolderKind;
  /** Why this folder cannot be used at all, in plain words. */
  problem?: string;
  /** Present when the folder is empty and there is a library to copy. */
  copy?: LibraryCopyEstimate;
}

/** copying: files are being copied. stopped: the copy ended early. ready: the next start of the app switches. */
export type LibrarySwitchStatus = 'copying' | 'stopped' | 'ready';

export interface LibrarySwitchState {
  mode: LibrarySwitchMode;
  to: string;
  status: LibrarySwitchStatus;
  filesDone: number;
  filesTotal: number;
  bytesDone: number;
  bytesTotal: number;
  /** Why it stopped, in plain words. Absent when the user stopped it. */
  error?: string;
}

/** What the last start of the app did with a switch, shown once. */
export interface LibrarySwitchOutcome {
  ok: boolean;
  to: string;
  error?: string;
}

export interface LibraryFolderState {
  root: string;
  defaultRoot: string;
  isDefault: boolean;
  /** The folder the user chose cannot be found right now. */
  missing: boolean;
  change: LibrarySwitchState | null;
  outcome: LibrarySwitchOutcome | null;
}
