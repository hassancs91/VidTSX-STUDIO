// Own-command jobs in Settings > Outside access (T36): the on/off switch and
// the folders commands may run in. Main checks every value.

export interface OwnCommandsState {
  /** Off by default: every command submit is refused (403). */
  enabled: boolean;
  /** Folders commands may run in (and below). Empty by default. */
  folders: string[];
  /** Approved commands (T37), grouped by the folder they run in. */
  approvals: OwnCommandApprovalGroup[];
}

/** One approved command as Settings shows it (T37). */
export interface OwnCommandApprovalView {
  id: string;
  folder: string;
  /** The program and the arguments that must match. */
  command: string;
  /** True for inline code: only exactly this command runs without asking. */
  exact: boolean;
  approvedAt: number;
}

export interface OwnCommandApprovalGroup {
  folder: string;
  approvals: OwnCommandApprovalView[];
}

/** A command job waiting for the user's yes (T37). */
export interface OwnCommandAsk {
  jobId: string;
  /** The command line as the caller sent it. */
  command: string;
  folder: string;
  callerName?: string;
  askedAt: number;
  /** When it fails if nobody answers. */
  expiresAt: number;
}

export interface OwnCommandAsksResponse {
  success: boolean;
  asks?: OwnCommandAsk[];
  error?: string;
}

/** Remove one approved command (T37). */
export interface OwnCommandApprovalRemoveRequest {
  id: string;
}

/** Pushed when a tray notification about an ask is clicked (T37). */
export interface OwnCommandOpenAskEvent {
  jobId: string;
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
