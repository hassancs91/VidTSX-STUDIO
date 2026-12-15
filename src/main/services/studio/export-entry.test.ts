import fs from 'fs/promises';
import os from 'os';
import path from 'path';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { StudioProject, StudioShot } from '../../../shared/types/studio';

const dirs = vi.hoisted(() => ({ app: '', userData: '', library: '' }));

vi.mock('electron', () => ({
  app: {
    isPackaged: false,
    getAppPath: () => dirs.app,
    getPath: (name: string) => (name === 'userData' ? dirs.userData : dirs.app),
    getVersion: () => '1.6.1',
    on: vi.fn(),
  },
  ipcMain: { handle: vi.fn(), on: vi.fn() },
  BrowserWindow: { getAllWindows: () => [] },
}));
vi.mock('../../../logging/log-engine', () => ({
  logEngine: { createLogger: () => ({ error: vi.fn(), warn: vi.fn(), info: vi.fn(), debug: vi.fn() }) },
}));
vi.mock('../settings', () => ({ getStudioProjectsRoot: async () => dirs.library }));
vi.mock('../settings-db', () => ({ getValue: () => undefined, setValue: vi.fn() }));
vi.mock('./project-brand', () => ({ resolveProjectBrand: async () => null }));
vi.mock('../render-queue-db', () => ({ peekQueueJobs: () => [] }));

import type { IpcMainInvokeEvent } from 'electron';
import { bundle } from '@remotion/bundler';
import { handleStudioShotModule } from '../../ipc/studio-shot-module-handler';
import { makeWebpackOverride } from '../bundle-webpack-override';
import { cleanupWrapper, generateWrapper } from '../composition-wrapper';
import { createExportEntry } from './export-entry';

const CONFIG = `export const compositionConfig = { id: 'shot', fps: 30, width: 1280, height: 720, durationInFrames: 60 };`;
const shotCode = (shown: string, head = '') =>
  `import React from 'react';\n${head}\n${CONFIG}\nconst code = \`\n${shown}\n\`;\nexport default function Shot() { return <pre>{code}</pre>; }\n`;

const shot = (id: string): StudioShot =>
  ({ id, name: id, kind: 'motion', status: 'ready', activeVersion: 1, config: { fps: 30, width: 1280, height: 720, durationInFrames: 60 } }) as unknown as StudioShot;

async function project(sources: Record<string, string>): Promise<StudioProject> {
  for (const [id, source] of Object.entries(sources)) {
    const dir = path.join(dirs.library, 'projects', 'p', 'shots', id);
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(path.join(dir, 'v1.tsx'), source, 'utf-8');
  }
  return {
    schemaVersion: 1,
    id: 'p',
    name: 'p',
    createdAt: '',
    updatedAt: '',
    settings: { width: 1280, height: 720, fps: 30, agent: {} },
    assets: [],
    timeline: {
      tracks: [
        {
          id: 'v1',
          kind: 'video',
          name: 'V1',
          clips: Object.keys(sources).map((id, i) => ({ id: `c${i}`, kind: 'tsx', tsx: { shotId: id, mode: 'cutaway' }, timelineStart: i * 2, duration: 2, sourceIn: 0 })),
        },
      ],
    },
    proposals: [],
    shots: Object.keys(sources).map(shot),
  } as unknown as StudioProject;
}

beforeAll(async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-export-entry-'));
  dirs.app = path.join(root, 'app');
  // Separate userData folder with spaces and non-English letters (Item 1).
  dirs.userData = path.join(root, 'User Data Çalışma');
  dirs.library = path.join(root, 'library');
  const kit = path.join(dirs.app, 'resources', 'shot-kit', 'core');
  await fs.mkdir(kit, { recursive: true });
  await fs.writeFile(path.join(kit, 'index.tsx'), 'export const EASINGS = {};\n');
  await fs.writeFile(path.join(kit, 'pack.json'), JSON.stringify({ schemaVersion: 1, id: 'core', version: '1.0.0' }));
});

afterAll(async () => {
  await fs.rm(path.dirname(dirs.app), { recursive: true, force: true });
});

describe('createExportEntry: the import check on each shot', () => {
  it('exports a shot that shows imports on screen, and leaves the shown text as written', async () => {
    const shown = "import fs from 'node:fs'\nconst x = require('fs')\nimport { EASINGS } from '@vidtsx/kit';";
    const entry = await createExportEntry(
      await project({ shown: shotCode(shown), kit: shotCode(shown, "import { EASINGS } from '@vidtsx/kit';") }),
      'http://127.0.0.1:1',
    );
    const dir = path.dirname(entry.entryPath);
    expect(dir).toBe(path.join(dirs.userData, 'studio-exports'));
    await expect(fs.stat(`${entry.entryPath}.json`)).resolves.toBeTruthy();
    await expect(fs.stat(path.join(dirs.app, '.vidtsx-temp', 'studio'))).rejects.toThrow();
    const copies = await Promise.all(['shown', 'kit'].map((id) => fs.readFile(path.join(dir, `studio-entry-p-shot-${id}-v1.tsx`), 'utf-8')));
    for (const copy of copies) expect(copy).toContain(shown);
    expect(copies[0]).not.toContain('kit-1.0.0');
    expect(copies[1]).toContain("import { EASINGS } from './studio-entry-p-kit-1.0.0/index.tsx';");
  });

  it('refuses a real import, naming the shot and the import', async () => {
    const refused = createExportEntry(await project({ three: shotCode('hi', "import {\n  Mesh,\n} from 'three';") }), 'http://127.0.0.1:1');
    await expect(refused).rejects.toThrow(/^Shot "three" \(v1\) cannot be exported\. It uses "three", which export does not support\./);
  });
});

describe('the preview warns about exactly what the export refuses', () => {
  const noConfig = (head: string) => shotCode('hi', head).replace(CONFIG, '');
  const cases: Array<[id: string, refused: boolean, source: string | null]> = [
    ['same-shown', false, shotCode("import fs from 'node:fs'")],
    ['same-import', true, shotCode('hi', "import { Mesh } from 'three';")],
    ['same-inside', true, shotCode("${require('three').REVISION}")],
    ['same-config', true, noConfig('')],
    ['same-shown-config-only', true, noConfig("const fake = `export const compositionConfig = { id: 'fake', fps: 30, durationInFrames: 30, width: 100, height: 100 };`;")],
    ['same-default', true, shotCode('hi').replace('export default', 'export')],
    ['same-shown-default-only', true, shotCode('export default function Fake() {}').replace('export default function Shot', 'export function Shot')],
    ['same-syntax', true, `${shotCode('hi')}\nconst = 1;`],
    ['same-constant', true, shotCode('hi', 'const a = 1;\nconst set = () => { a = 2; };')],
    ['same-missing', true, null],
  ];

  it.each(cases)('%s', async (id, refused, source) => {
    const doc = await project({ [id]: source ?? '' });
    if (source === null) await fs.rm(path.join(dirs.library, 'projects', 'p', 'shots', id, 'v1.tsx'));
    const preview = await handleStudioShotModule({} as IpcMainInvokeEvent, { projectId: 'p', shotId: id, version: 1 });
    const exported = await createExportEntry(doc, 'http://127.0.0.1:1').then(() => null, (err: Error) => err.message);

    expect(exported !== null).toBe(refused);
    expect(exported).toBe(preview.exportProblem ? `Shot "${id}" (v1) cannot be exported. ${preview.exportProblem}` : null);
    // Refused for its imports or its length: it still plays in the preview.
    if (source !== null && id !== 'same-syntax') {
      expect(preview.success, preview.error).toBe(true);
      expect(preview.moduleUrl).toMatch(/^http/);
    }
  });
});

describe('real Remotion bundle from userData/studio-exports with spaces and non-ASCII path', () => {
  it('bundles a generated Studio export entry outside the app root', async () => {
    const repoRoot = path.resolve(__dirname, '..', '..', '..', '..');
    const entry = await createExportEntry(
      await project({ hello: shotCode('hello world') }),
      'http://127.0.0.1:1',
    );
    expect(path.dirname(entry.entryPath)).toBe(path.join(dirs.userData, 'studio-exports'));
    const wrapper = await generateWrapper(entry.entryPath);
    const outDir = path.join(dirs.userData, 'bundle-out');
    try {
      await bundle({
        entryPoint: wrapper.wrapperPath,
        outDir,
        rootDir: repoRoot,
        enableCaching: false,
        webpackOverride: makeWebpackOverride({ appPath: repoRoot }),
      });
      await expect(fs.stat(path.join(outDir, 'index.html'))).resolves.toBeTruthy();
    } finally {
      await cleanupWrapper(wrapper.wrapperPath);
    }
  }, 120_000);
});
