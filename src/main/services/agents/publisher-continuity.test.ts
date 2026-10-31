import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

// agent-store reaches paths.ts for its default roots; every test passes roots
// explicitly, so the app only has to exist, not to be real.
vi.mock('electron', () => ({
  app: { getPath: () => 'C:/tmp', isPackaged: false, getAppPath: () => 'C:/tmp', getVersion: () => '1.0.0' },
}));

import { AGENT_TOOL_IDS } from '../../../shared/agents/tool-ids';
import { ARTIFACT_KINDS, INTERACTION_KINDS } from '../../../shared/types/agents';
import type { AgentPackageDeps } from './agent-package';
import {
  installAgentPackage,
  scanAgents,
  type AgentStoreRoots,
  type InstallAgentOptions,
} from './agent-store';
import { publisherChangeNeedsConfirm, type AgentSigner } from './publisher-continuity';
import { testKeyPair, writeTestAgentPackage } from './test-package-builder';

const vidtsxA = testKeyPair(); // a shipped publisher key
const vidtsxB = testKeyPair(); // the same publisher after a key rotation
const acme = testKeyPair(); // a publisher the app does not know
const mallory = testKeyPair(); // and another

const deps: AgentPackageDeps = {
  manifestContext: {
    appVersion: '1.0.0',
    toolIds: AGENT_TOOL_IDS,
    artifactKinds: ARTIFACT_KINDS,
    interactionKinds: INTERACTION_KINDS,
  },
  publishers: [
    { keyId: 'vidtsx-a', name: 'VidTSX', publicKey: vidtsxA.publicKeyBase64 },
    { keyId: 'vidtsx-b', name: 'VidTSX', publicKey: vidtsxB.publicKeyBase64 },
  ],
};

let dir: string;
let roots: AgentStoreRoots;
let packed = 0;

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'agent-publisher-'));
  roots = { userDir: path.join(dir, 'user'), builtinDir: path.join(dir, 'builtin') };
});

afterEach(async () => {
  await fs.rm(dir, { recursive: true, force: true });
});

async function pack(version: string, signer?: { privateKeyPem: string }, keyId = 'key'): Promise<string> {
  const file = path.join(dir, `agent-${packed++}.vidtsxagent`);
  await writeTestAgentPackage(file, {
    manifest: { version },
    ...(signer ? { signWith: { privateKeyPem: signer.privateKeyPem, keyId } } : {}),
  });
  return file;
}

const install = (file: string, options: InstallAgentOptions = {}) =>
  installAgentPackage(file, deps, options, roots);

const inUse = async () => (await scanAgents(deps, roots))[0];

/** An unpacked, unsigned folder in the built-in root — how a built-in ships. */
async function writeBuiltin(version: string): Promise<void> {
  const folder = path.join(roots.builtinDir, 'test', 'agent');
  await fs.mkdir(folder, { recursive: true });
  await fs.writeFile(path.join(folder, 'AGENT.md'), '# Built in\n');
  await fs.writeFile(
    path.join(folder, 'agent.json'),
    JSON.stringify({
      formatVersion: 1,
      id: 'test/agent',
      name: 'Built in',
      version,
      description: '',
      author: { name: 'VidTSX' },
      minAppVersion: '1.0.0',
      prompt: 'AGENT.md',
      tools: ['write_document'],
      files: [{ path: 'AGENT.md', size: 11, sha256: 'd'.repeat(64) }],
    }),
  );
}

describe('publisherChangeNeedsConfirm', () => {
  const vidtsx: AgentSigner = { kind: 'vidtsx' };
  const unsigned: AgentSigner = { kind: 'unsigned' };
  const keyA: AgentSigner = { kind: 'key', publicKey: 'A' };
  const keyB: AgentSigner = { kind: 'key', publicKey: 'B' };

  it('asks only on a move away from the publisher you have', () => {
    for (const incoming of [vidtsx, keyA, unsigned]) {
      expect(publisherChangeNeedsConfirm(null, incoming)).toBe(false);
      expect(publisherChangeNeedsConfirm(unsigned, incoming)).toBe(false);
    }
    expect(publisherChangeNeedsConfirm(vidtsx, vidtsx)).toBe(false);
    expect(publisherChangeNeedsConfirm(vidtsx, keyA)).toBe(true);
    expect(publisherChangeNeedsConfirm(vidtsx, unsigned)).toBe(true);
    expect(publisherChangeNeedsConfirm(keyA, vidtsx)).toBe(false);
    expect(publisherChangeNeedsConfirm(keyA, keyA)).toBe(false);
    expect(publisherChangeNeedsConfirm(keyA, keyB)).toBe(true);
    expect(publisherChangeNeedsConfirm(keyA, unsigned)).toBe(true);
  });
});

describe('installing over a different publisher', () => {
  it('asks before another key replaces the copy you have, and writes nothing while it asks', async () => {
    await install(await pack('1.0.0', acme));

    const file = await pack('2.0.0', mallory);
    const asked = await install(file);
    expect(asked.needsConfirm).toBe('publisher');
    expect(asked.installed?.manifest.version).toBe('1.0.0');
    expect((await inUse()).manifest.version).toBe('1.0.0');

    const confirmed = await install(file, { confirmPublisherChange: true });
    expect(confirmed.agent?.manifest.version).toBe('2.0.0');
  });

  it('matches on the key, not on the keyId a package claims', async () => {
    await install(await pack('1.0.0', acme, 'acme-1'));
    // The same key under a new label is the same publisher…
    expect((await install(await pack('1.1.0', acme, 'acme-renamed'))).agent).toBeDefined();
    // …and another key wearing acme's label is not.
    expect((await install(await pack('1.2.0', mallory, 'acme-1'))).needsConfirm).toBe('publisher');
  });

  it('asks before an unsigned package replaces a signed one', async () => {
    await install(await pack('1.0.0', acme));
    expect((await install(await pack('2.0.0'))).needsConfirm).toBe('publisher');
  });

  it('asks nothing over an unsigned copy, nor for a package the app verifies', async () => {
    await install(await pack('1.0.0'));
    expect((await install(await pack('1.1.0', acme))).agent).toBeDefined();
    expect((await install(await pack('1.2.0', vidtsxA))).agent).toBeDefined();
  });

  it('treats a rotated VidTSX key as the same publisher', async () => {
    await install(await pack('1.0.0', vidtsxA));
    expect((await install(await pack('1.1.0', vidtsxB))).agent).toBeDefined();
    expect((await install(await pack('1.2.0', acme))).needsConfirm).toBe('publisher');
  });

  it('guards a built-in like a VidTSX-signed copy', async () => {
    await writeBuiltin('1.0.0');
    const asked = await install(await pack('9.0.0'));
    expect(asked).toMatchObject({ needsConfirm: 'publisher', installed: { origin: 'builtin' } });
    expect((await inUse()).origin).toBe('builtin');

    expect((await install(await pack('9.0.0', vidtsxA))).agent).toBeDefined();
    expect((await inUse()).origin).toBe('user');
  });

  it('compares with the copy in use, not a user copy a newer built-in hides', async () => {
    await install(await pack('1.0.0'));
    await writeBuiltin('2.0.0');
    expect((await install(await pack('3.0.0'))).needsConfirm).toBe('publisher');
  });

  it('asks about the publisher first, then the downgrade', async () => {
    await install(await pack('2.0.0', acme));
    const file = await pack('1.0.0', mallory);

    expect((await install(file)).needsConfirm).toBe('publisher');
    expect(await install(file, { confirmPublisherChange: true })).toEqual({
      needsConfirm: 'downgrade',
      installedVersion: '2.0.0',
    });
    const both = await install(file, { confirmPublisherChange: true, confirmDowngrade: true });
    expect(both.agent?.manifest.version).toBe('1.0.0');
  });
});
