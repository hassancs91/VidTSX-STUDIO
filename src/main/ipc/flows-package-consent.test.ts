// F2: a double-clicked `.vidtsxflow` must not install unseen. The path the OS
// hands the app (argv → pending-open) is claimed by the Flows screen and sent
// to FLOWS_IMPORT; that first call only READS the package and answers
// `needsConfirm: 'install'` with a preview for the dialog. Only the second
// call, with `confirmInstall` (the dialog's Install), writes the flow. Cancel
// = no second call = nothing on disk.

import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'fs/promises';
import os from 'os';
import path from 'path';

const roots = vi.hoisted(() => ({ user: '', builtin: '' }));

vi.mock('electron', () => ({
  app: { getPath: () => os.tmpdir(), isPackaged: false, getAppPath: () => os.tmpdir(), getVersion: () => '1.1.0' },
  dialog: { showOpenDialog: vi.fn(), showSaveDialog: vi.fn() },
}));
vi.mock('../utils/paths', () => ({
  getFlowsDir: () => roots.user,
  getBuiltinFlowsDir: () => roots.builtin,
}));
vi.mock('../services/flows/flow-package-context', async () => {
  const { AGENT_TOOL_IDS } = await import('../../shared/agents/tool-ids');
  return { buildFlowPackageDeps: () => ({ manifestContext: { appVersion: '1.1.0', toolIds: AGENT_TOOL_IDS } }) };
});
vi.mock('../services/agents/tools/registry-core', () => ({ getNode: () => undefined }));
vi.mock('../services/flows/flow-catalog', () => ({ ensureFlowCatalog: vi.fn(async () => undefined) }));
vi.mock('../services/flows/flow-project-view', () => ({ decorateProject: (p: unknown) => p }));
vi.mock('../services/flows/flow-service', () => ({ loadFlowDoc: vi.fn() }));
vi.mock('../services/flows-projects-db', () => ({
  createFlow: vi.fn(),
  loadFlow: (id: string) => ({ id, name: 'Test flow', source: 'installed', graphJson: '{}' }),
}));

import type { IpcMainInvokeEvent } from 'electron';
import { handleFlowsImport, handleFlowsPendingPackage } from './flows-package-handlers';
import { clearPendingPackage, packageFromArgv, setPendingPackage } from '../services/packages/pending-open';
import { writeTestFlowPackage } from '../services/flows/test-flow-package-builder';

const event = {} as IpcMainInvokeEvent;
let dir: string;

async function installedFolders(): Promise<string[]> {
  try {
    return await fs.readdir(roots.user, { recursive: true });
  } catch {
    return [];
  }
}

/** The OS double-click: argv → parked → the Flows screen's claim. */
async function doubleClick(file: string): Promise<string> {
  const pkg = packageFromArgv(['VidTSX.exe', file]);
  expect(pkg?.kind).toBe('flow');
  if (pkg) setPendingPackage(pkg);
  const claimed = await handleFlowsPendingPackage();
  expect(claimed.filePath).toBe(file);
  return claimed.filePath ?? '';
}

beforeEach(async () => {
  dir = await fs.mkdtemp(path.join(os.tmpdir(), 'flow-consent-'));
  roots.user = path.join(dir, 'user');
  roots.builtin = path.join(dir, 'builtin');
  clearPendingPackage();
});

afterEach(async () => {
  clearPendingPackage();
  await fs.rm(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
});

describe('F2: a double-clicked .vidtsxflow asks before it installs', () => {
  it('the first import call only reads the unsigned package and asks; nothing is written', async () => {
    const file = path.join(dir, 'in', 'contact-sheet.vidtsxflow');
    await writeTestFlowPackage(file, { manifest: { name: 'Frame contact sheet', description: 'Grid of frames' } });

    const res = await handleFlowsImport(event, { path: await doubleClick(file) });

    expect(res.error).toBeUndefined();
    expect(res.success).toBe(false);
    expect(res.needsConfirm).toBe('install');
    expect(res.filePath).toBe(file);
    expect(res.preview).toMatchObject({
      id: 'test/flow',
      name: 'Frame contact sheet',
      description: 'Grid of frames',
      version: '1.0.0',
      author: 'Tests',
      signature: 'unsigned',
    });
    expect(res.preview?.steps).toBeGreaterThan(0);
    expect(res.project).toBeUndefined();
    expect(await installedFolders()).toEqual([]);
  });

  it('Cancel (no second call) leaves nothing installed; Install (confirmInstall) installs it', async () => {
    const file = path.join(dir, 'in', 'flow.vidtsxflow');
    await writeTestFlowPackage(file);
    const claimed = await doubleClick(file);

    await handleFlowsImport(event, { path: claimed });
    expect(await installedFolders()).toEqual([]);
    // The claim is one-shot: a second screen cannot re-import behind the dialog.
    expect((await handleFlowsPendingPackage()).filePath).toBeUndefined();

    const installed = await handleFlowsImport(event, { path: claimed, confirmInstall: true });
    expect(installed.success).toBe(true);
    expect(installed.needsConfirm).toBeUndefined();
    expect(installed.project?.id).toBe('test/flow');
    expect((await installedFolders()).some((p) => p.endsWith('flow.json'))).toBe(true);
  });

  it('a tampered package is refused at the read, before any dialog', async () => {
    const { generateKeyPairSync } = await import('crypto');
    const { privateKey } = generateKeyPairSync('ed25519');
    const file = path.join(dir, 'in', 'tampered.vidtsxflow');
    await writeTestFlowPackage(file, {
      signWith: { privateKeyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }).toString(), keyId: 'vidtsx-test' },
      tamperAfterSigning: (m) => {
        m.name = 'Changed after signing';
      },
    });

    const res = await handleFlowsImport(event, { path: file });
    expect(res.success).toBe(false);
    expect(res.needsConfirm).toBeUndefined();
    expect(res.error).toBeTruthy();
    expect(await installedFolders()).toEqual([]);
  });
});
