// Own-command jobs in Settings > Outside access (T36): the on/off switch and
// the folders commands may run in. Main checks every value.

export interface OwnCommandsState {
  /** Off by default: every command submit is refused (403). */
  enabled: boolean;
  /** Folders commands may run in (and below). Empty by default. */
  folders: string[];
}

export interface OwnCommandsResponse {
  success: boolean;
  state?: OwnCommandsState;
  error?: string;
}

export interface OwnCommandsSetRequest {
  enabled?: boolean;
  folders?: string[];
}

/** The folder picker's answer (cancelled: the user closed it). */
export interface OwnCommandsPickResponse {
  success: boolean;
  folder?: string;
  cancelled?: boolean;
  error?: string;
}
