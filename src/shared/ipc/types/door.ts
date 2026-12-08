// Settings > Outside access (release-1.6 step 5): the door, a local API for
// scripts and Claude Code. Off by default; listens on this machine only.

export interface DoorState {
  /** The user turned the door on (saved). */
  enabled: boolean;
  /** The server is listening right now. */
  running: boolean;
  /** The port the door uses (default 47811). */
  port: number;
  /** A token exists (it is only sent to the window on Show). */
  hasToken: boolean;
  /** When the token was last made (ms since 1970), 0 if none. */
  tokenCreatedAt: number;
  /** The Claude Code setup command (T34): never copied, copied for the
   *  current port and token, or copied before one of them changed. */
  setupCommand: 'never' | 'current' | 'stale';
  /** Why the door is off although it was asked to be on (a busy port). */
  problem?: string;
}

export interface DoorStateResponse {
  success: boolean;
  state?: DoorState;
  error?: string;
}

/** Turn the door on or off, or change its port; main checks every value. */
export interface DoorSetRequest {
  enabled?: boolean;
  port?: unknown;
}

/** Settings' "Copy the Claude Code setup command": main puts the command on
 *  the clipboard itself, so the token never reaches the window this way. */
export interface DoorSetupCopyResponse {
  success: boolean;
  state?: DoorState;
  error?: string;
}

export interface DoorTokenResponse {
  success: boolean;
  token?: string;
  state?: DoorState;
  error?: string;
}
