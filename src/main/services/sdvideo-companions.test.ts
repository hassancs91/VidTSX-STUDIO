import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { missingVideoCompanions, resolveVideoCompanions } from './sdvideo-companions';
import { loraNameOf, planLoras, withLoraTags } from '../../local-image-engine/lora-args';
import { VIDEO_MODEL_CATALOG } from '../../local-video-engine/model-registry';
import type { VideoCompanionRequirement, VideoModelMeta } from '../../local-video-engine/types';

const BASE = VIDEO_MODEL_CATALOG[0].meta;

const VAE: VideoCompanionRequirement = {
  kind: 'vae',
  fileNames: ['test-only-video-vae.safetensors'],
  sourceUrl: 'https://example.com/vae',
  sizeLabel: '250 MB',
};
const ENCODER: VideoCompanionRequirement = {
  kind: 't5xxl',
  fileNames: ['test-only-umt5.gguf'],
  sourceUrl: 'https://example.com/umt5',
  sizeLabel: '4 GB',
};
const FEW_STEP: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['few-step-4.safetensors'],
  sourceUrl: 'https://example.com/few-step',
  sizeLabel: '700 MB',
  sha256: 'a'.repeat(64),
};
const HALF: VideoCompanionRequirement = {
  kind: 'lora',
  fileNames: ['style.safetensors'],
  sourceUrl: 'https://example.com/style',
  sizeLabel: '100 MB',
  strength: 0.5,
};

function metaWith(companions: VideoCompanionRequirement[]): VideoModelMeta {
  return { ...BASE, companions };
}

let root: string;
let loraDir: string;

async function touch(dir: string, name: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), 'x');
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-video-lora-'));
  loraDir = path.join(root, 'loras', BASE.family);
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('resolveVideoCompanions: single-file companions (unchanged behaviour)', () => {
  it('prefers the file next to the model, then the video models folder', async () => {
    const modelDir = path.join(root, 'wan');
    await touch(modelDir, 'test-only-video-vae.safetensors');
    await touch(root, 'test-only-video-vae.safetensors');
    await touch(root, 'test-only-umt5.gguf');

    const result = resolveVideoCompanions(metaWith([ENCODER, VAE]), modelDir, root);

    expect(result.issues).toEqual([]);
    expect(result.loras).toBeUndefined();
    expect(result.companionPaths).toEqual({
      t5xxl: path.join(root, 'test-only-umt5.gguf'),
      vae: path.join(modelDir, 'test-only-video-vae.safetensors'),
    });
  });

  it('reports a missing companion with the folders it searched', () => {
    const modelDir = path.join(root, 'wan');
    const result = resolveVideoCompanions(metaWith([VAE]), modelDir, root);
    expect(result.issues).toEqual([
      {
        code: 'missing-companion',
        kind: 'vae',
        expectedNames: VAE.fileNames,
        searchedDirs: [modelDir, root],
        sourceUrl: VAE.sourceUrl,
      },
    ]);
  });
});

describe('resolveVideoCompanions: lora companions', () => {
  it('turns the LoRAs found in loras\\<family> into resolved.loras', async () => {
    await touch(root, 'test-only-video-vae.safetensors');
    await touch(loraDir, 'few-step-4.safetensors');
    await touch(loraDir, 'style.safetensors');

    const result = resolveVideoCompanions(metaWith([VAE, FEW_STEP, HALF]), root, root);

    expect(result.issues).toEqual([]);
    expect(result.companionPaths).toEqual({ vae: path.join(root, 'test-only-video-vae.safetensors') });
    expect(result.loras).toEqual({
      dir: loraDir,
      uses: [{ name: 'few-step-4' }, { name: 'style', strength: 0.5 }],
    });
  });

  it('a LoRA that sits in the video models folder itself is a missing companion', async () => {
    await touch(root, 'few-step-4.safetensors');

    const result = resolveVideoCompanions(metaWith([FEW_STEP]), root, root);

    expect(result.loras).toBeUndefined();
    expect(result.issues).toEqual([
      {
        code: 'missing-companion',
        kind: 'lora',
        expectedNames: FEW_STEP.fileNames,
        searchedDirs: [loraDir],
        sourceUrl: FEW_STEP.sourceUrl,
      },
    ]);
  });

  it('feeds the runner: one folder and one tag per LoRA', async () => {
    await touch(loraDir, 'few-step-4.safetensors');
    const { loras } = resolveVideoCompanions(metaWith([FEW_STEP]), root, root);

    const plan = planLoras(loras);
    expect(plan?.dir).toBe(loraDir);
    expect(withLoraTags('a slow pan', plan?.uses ?? [])).toContain('<lora:few-step-4:1.0>');
  });
});

describe('missingVideoCompanions', () => {
  it('looks for a LoRA in its LoRA folder and for the rest in the video models folder', async () => {
    const meta = metaWith([VAE, FEW_STEP]);
    await touch(root, 'few-step-4.safetensors'); // the wrong place for a LoRA

    expect(missingVideoCompanions(meta, root)).toEqual([VAE, FEW_STEP]);

    await touch(root, 'test-only-video-vae.safetensors');
    await touch(loraDir, 'few-step-4.safetensors');
    expect(missingVideoCompanions(meta, root)).toEqual([]);
  });
});

describe('the video catalogue', () => {
  it('every lora companion has a file name the prompt tag can carry', () => {
    const requirements = VIDEO_MODEL_CATALOG.flatMap((profile) => profile.meta.companions ?? []).filter(
      (req) => req.kind === 'lora',
    );

    for (const req of requirements) {
      for (const fileName of req.fileNames) {
        const plan = planLoras({ dir: 'loras', uses: [{ name: loraNameOf(fileName), strength: req.strength }] });
        expect(() => withLoraTags('p', plan?.uses ?? [])).not.toThrow();
      }
    }
  });
});
