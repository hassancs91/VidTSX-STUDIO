// T84: a MOSS-Image model or companion cut short of its catalogue size used to
// scan "Ready" and fail later with "sd-cli exit code 1". The scan now flags it,
// Generate names the file, and "Download again" fetches it over itself.
import { mkdtempSync, rmSync, writeFileSync } from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({ dir: '', enqueueDownload: vi.fn() }));

vi.mock('electron', () => ({ app: { getPath: () => os.tmpdir(), isPackaged: false } }));
vi.mock('./settings', () => ({ getImageModelsFolder: async () => h.dir }));
vi.mock('./sdimage-models', () => ({ isSdCliInstalled: () => true }));
vi.mock('./download-manager', () => ({ enqueueDownload: h.enqueueDownload }));
vi.mock('./licence-guard', () => ({ assertLicencesAccepted: async () => undefined }));

import { incompleteFileIssue, incompleteFileMessage } from './model-file-integrity';
import { resolveInstalledModel, scanImageLibrary } from './sdimage-library';
import { downloadModelCompanions } from './sdimage-download';

const MOSS_FILES = ['MOSS-Image-SFT-Q4_0.gguf', 'Qwen3.5-9B-Q4_K_M.gguf', 'flux2-vae.safetensors', 'tokenizer_qwen3.5.json'];

beforeEach(() => {
  h.dir = mkdtempSync(path.join(os.tmpdir(), 'vidtsx-t84-'));
  h.enqueueDownload.mockReset();
  h.enqueueDownload.mockResolvedValue(undefined);
});
afterEach(() => rmSync(h.dir, { recursive: true, force: true }));

describe('incompleteFileIssue', () => {
  it('flags a file shorter than its catalogue size, naming it', () => {
    const file = path.join(h.dir, 'tokenizer_qwen3.5.json');
    writeFileSync(file, '{"a":');
    expect(incompleteFileIssue('tokenizer', file, 100, 'tokenizer_qwen3.5.json')).toEqual({
      code: 'incomplete-file',
      kind: 'tokenizer',
      fileName: 'tokenizer_qwen3.5.json',
      filePath: file,
      expectedBytes: 100,
      actualBytes: 5,
    });
  });

  it('passes a full-size or longer file, another name, an unknown size and a missing file', () => {
    const file = path.join(h.dir, 'a.gguf');
    writeFileSync(file, '12345');
    expect(incompleteFileIssue('model', file, 5, 'a.gguf')).toBeNull();
    expect(incompleteFileIssue('model', file, 4, 'a.gguf')).toBeNull();
    expect(incompleteFileIssue('model', file, 100, 'b.gguf')).toBeNull();
    expect(incompleteFileIssue('model', file, undefined, 'a.gguf')).toBeNull();
    expect(incompleteFileIssue('model', path.join(h.dir, 'gone.gguf'), 100, 'gone.gguf')).toBeNull();
  });

  it('the message names the file and what to do, with no path', () => {
    const text = incompleteFileMessage('MOSS-Image', { kind: 'tokenizer', fileName: 'tokenizer_qwen3.5.json' });
    expect(text).toContain('tokenizer file "tokenizer_qwen3.5.json" is incomplete');
    expect(text).toContain('Download again');
  });
});

describe('the image library scan with cut-off MOSS files', () => {
  it('a short model and short companions are not ready and each carries an issue naming the file', async () => {
    for (const name of MOSS_FILES) writeFileSync(path.join(h.dir, name), 'cut');
    const scan = await scanImageLibrary();
    const moss = scan.installed.find((m) => m.id === 'moss-image-sft-q4');
    expect(moss).toBeDefined();
    const incomplete = moss!.issues.filter((i) => i.code === 'incomplete-file');
    expect(incomplete.map((i) => (i.code === 'incomplete-file' ? i.fileName : ''))).toEqual(MOSS_FILES);
    expect(moss!.issues.length).toBeGreaterThan(0); // ready = no issues
    expect(() => resolveInstalledModel(moss!, scan.root)).toThrow(/model file "MOSS-Image-SFT-Q4_0\.gguf" is incomplete/);
  });

  it('Generate names a cut-off companion when the model itself is whole', async () => {
    for (const name of MOSS_FILES) writeFileSync(path.join(h.dir, name), 'cut');
    const scan = await scanImageLibrary();
    const moss = scan.installed.find((m) => m.id === 'moss-image-sft-q4')!;
    const withoutModelIssue = { ...moss, issues: moss.issues.filter((i) => !(i.code === 'incomplete-file' && i.kind === 'model')) };
    expect(() => resolveInstalledModel(withoutModelIssue, scan.root)).toThrow(/text encoder file "Qwen3\.5-9B-Q4_K_M\.gguf" is incomplete/);
  });

  it('"Download again" fetches the cut model and every cut companion over themselves', async () => {
    for (const name of MOSS_FILES) writeFileSync(path.join(h.dir, name), 'cut');
    await scanImageLibrary();
    await downloadModelCompanions('moss-image-sft-q4');
    const finals = h.enqueueDownload.mock.calls.map((c) => path.basename((c[0] as { finalizePath: string }).finalizePath));
    expect(finals).toEqual(MOSS_FILES);
  });
});
