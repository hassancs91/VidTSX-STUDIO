// Same publisher, or ask first (agents plan §1.6).
//
// Install compares VERSIONS; this compares SIGNERS. Without it, a package that
// reuses the id of an agent you already run — signed by someone else, or by
// nobody — replaces it on one click with a higher version number. Reading the
// trust tag in the import dialog is the only thing standing in the way today,
// and an update that installs from a feed would not have even that. So a
// change of publisher stops the install and asks, the way a downgrade does.
//
// A signer is matched on KEY BYTES, never on `keyId`, which an unknown
// publisher writes themselves. The app's own trust is the one exception: a
// built-in and a package verified against a shipped publisher key are the same
// signer, so VidTSX can rotate its key, or ship a built-in as a package,
// without anyone being asked.
//
// Only a move AWAY from what you have asks. Replacing an unsigned copy asks
// nothing (there was no publisher to protect), and a package the app verifies
// never asks, because "verified" is the app vouching for it.

import type { SignatureOutcome } from './agent-signing';

export type AgentSigner =
  /** A built-in, or verified against a shipped publisher key. */
  | { kind: 'vidtsx' }
  /** Signed by a key the app does not know, identified by that key. */
  | { kind: 'key'; publicKey: string }
  | { kind: 'unsigned' };

export function signerOf(origin: 'builtin' | 'user', signature: SignatureOutcome): AgentSigner {
  if (origin === 'builtin' || signature.status === 'verified') return { kind: 'vidtsx' };
  if (signature.status === 'signed-unknown') {
    return { kind: 'key', publicKey: signature.publicKey ?? '' };
  }
  return { kind: 'unsigned' };
}

/**
 * Whether replacing `current` (the copy this id runs as now, or null when there
 * is none) with a package signed by `incoming` needs the user's yes.
 */
export function publisherChangeNeedsConfirm(
  current: AgentSigner | null,
  incoming: AgentSigner,
): boolean {
  if (!current || current.kind === 'unsigned') return false;
  if (incoming.kind === 'vidtsx') return false;
  if (current.kind === 'vidtsx') return true;
  return incoming.kind !== 'key' || incoming.publicKey !== current.publicKey;
}
