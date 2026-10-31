// Reading ONE agent folder off disk (agents plan §1.5) — the half of the store
// that turns `<root>/<namespace>/<name>/` into an `InstalledAgent`, or skips
// it. `agent-store.ts` walks the roots and installs; this file only reads.

import fs from 'fs/promises';
import path from 'path';
import { logEngine } from '../../../logging/log-engine';
import { AGENT_MANIFEST_NAME, parseAgentManifest } from '../../../shared/agents/manifest';
import { agentDirSegments } from '../../../shared/agents/ids';
import type { InstalledAgent } from '../../../shared/types/agents';
import {
  AGENT_SIGNATURE_NAME,
  AgentSignatureError,
  parseSignatureFile,
  verifyAgentSignature,
} from './agent-signing';
import type { AgentPackageDeps } from './agent-package';
import { signerOf, type AgentSigner } from './publisher-continuity';

const log = logEngine.createLogger('AgentStore');

export async function readJson(file: string): Promise<unknown | null> {
  try {
    return JSON.parse(await fs.readFile(file, 'utf-8')) as unknown;
  } catch {
    return null;
  }
}

/**
 * Read one installed folder, or null when it is not a usable agent.
 *
 * The signature is re-verified from `signature.json` on every read: it is a
 * few hundred bytes of ed25519 and it is what the trust tag claims. The per-FILE
 * hashes are not re-checked here — they were verified as each byte landed at
 * install time, and re-hashing a tree on every list would make the Agents page
 * pay for a guarantee the extraction already gave.
 */
export async function readAgentFolder(
  dir: string,
  origin: 'builtin' | 'user',
  deps: AgentPackageDeps,
): Promise<InstalledAgent | null> {
  return (await readAgentFolderWithSigner(dir, origin, deps))?.agent ?? null;
}

/** `readAgentFolder`, plus who signed it — what an install compares against. */
export async function readAgentFolderWithSigner(
  dir: string,
  origin: 'builtin' | 'user',
  deps: AgentPackageDeps,
): Promise<{ agent: InstalledAgent; signer: AgentSigner } | null> {
  const raw = await readJson(path.join(dir, AGENT_MANIFEST_NAME));
  if (raw === null) return null;

  try {
    const manifest = parseAgentManifest(raw, deps.manifestContext);
    // The folder must be the one the id names, or every path later built from
    // the id would point somewhere else.
    const [namespace, name] = agentDirSegments(manifest.id);
    if (path.basename(path.dirname(dir)) !== namespace || path.basename(dir) !== name) {
      log.warn('Agent folder does not match its id — skipping', { dir, id: manifest.id });
      return null;
    }

    const signatureRaw = await readJson(path.join(dir, AGENT_SIGNATURE_NAME));
    const signatureFile = signatureRaw === null ? null : parseSignatureFile(signatureRaw);
    if (signatureRaw !== null && !signatureFile) {
      log.warn('Agent signature.json is unreadable — skipping', { dir });
      return null;
    }
    // `raw`, not `manifest`: the signature covers the bytes the publisher
    // wrote, which is also what the installer copied into this folder.
    const outcome = verifyAgentSignature(raw, signatureFile, deps.publishers);

    // A built-in has no signature and needs none — it is inside the signed
    // installer already. Its `signature` therefore reads `unsigned`, and the
    // UI must let `origin: 'builtin'` outrank the trust tag (§1.7) rather than
    // labelling a shipped agent "Unverified".
    const agent: InstalledAgent = {
      manifest,
      origin,
      dir,
      signature: outcome.status,
      ...(outcome.keyId ? { keyId: outcome.keyId } : {}),
    };
    return { agent, signer: signerOf(origin, outcome) };
  } catch (err) {
    const reason = err instanceof AgentSignatureError ? err.message : String(err);
    log.warn('Skipping unusable agent folder', { dir, reason });
    return null;
  }
}
