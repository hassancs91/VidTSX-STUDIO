import type { LibraryFolderCheck, LibraryFolderState, LibrarySwitchMode } from '../../types/library-folder';

// ─── Library folder setting (docs/studio/LIBRARY_FOLDER_DESIGN.md) ───

/** Every call that changes something answers with the state after it. */
export interface LibraryFolderStateResponse {
  success: boolean;
  state?: LibraryFolderState;
  error?: string;
}

/** null = the default folder. */
export interface LibraryFolderPathRequest {
  path: string | null;
}

export interface LibraryFolderCheckResponse {
  success: boolean;
  check?: LibraryFolderCheck;
  error?: string;
}

export interface LibraryFolderSwitchRequest {
  path: string | null;
  mode: LibrarySwitchMode;
}

export interface LibraryFolderPickResponse {
  path: string | null;
}

export interface LibraryFolderRestartRequest {
  /** Restart although work is running. */
  force?: boolean;
}

export interface LibraryFolderRestartResponse {
  success: boolean;
  /** Plain sentences, one per kind of work a restart would stop. */
  blockers?: string[];
  error?: string;
}

export interface LibraryFolderSimpleResponse {
  success: boolean;
  error?: string;
}
