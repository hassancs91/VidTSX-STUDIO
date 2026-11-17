import { promises as fs } from 'fs';
import * as os from 'os';
import * as path from 'path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { missingCompanionsFor, resolveCompanions } from './sdimage-companions';
import { companionDirFor, companionPlaceHint, loraDirFor } from './lora-companions';
import { loraNameOf, planLoras, withLoraTags } from '../../local-image-engine/lora-args';
import { FAMILY_PRESETS } from '../../local-image-engine/family-presets';
import { SD_MODEL_CATALOG } from '../../local-image-engine/model-registry';
import type { CompanionRequirement, SdModelMeta } from '../../local-image-engine/types';

const BASE = SD_MODEL_CATALOG[0].meta;

const DETAIL: CompanionRequirement = {
  kind: 'lora',
  fileNames: ['detail.safetensors', 'detail.gguf'],
  sourceUrl: 'https://example.com/detail',
  sizeLabel: '150 MB',
};
const TURBO: CompanionRequirement = {
  kind: 'lora',
  fileNames: ['turbo-4step.safetensors'],
  sourceUrl: 'https://example.com/turbo',
  sizeLabel: '300 MB',
  strength: 0.8,
};
const VAE: CompanionRequirement = {
  kind: 'vae',
  fileNames: ['test-only-vae.safetensors'],
  sourceUrl: 'https://example.com/vae',
  sizeLabel: '300 MB',
};

function metaWith(companions: CompanionRequirement[], extra: Partial<SdModelMeta> = {}): SdModelMeta {
  return { ...BASE, allInOne: false, companions, ...extra };
}

let root: string;
let loraDir: string;

async function touch(dir: string, name: string): Promise<void> {
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(path.join(dir, name), 'x');
}

beforeEach(async () => {
  root = await fs.mkdtemp(path.join(os.tmpdir(), 'vidtsx-image-lora-'));
  loraDir = path.join(root, 'loras', BASE.family);
});

afterEach(async () => {
  await fs.rm(root, { recursive: true, force: true });
});

describe('the LoRA folder', () => {
  it('is loras\\<family> under the models folder', () => {
    expect(loraDirFor(root, 'flux1')).toBe(path.join(root, 'loras', 'flux1'));
  });

  it('a lora companion belongs there, every other companion in the models folder', () => {
    expect(companionDirFor('lora', root, 'flux1')).toBe(path.join(root, 'loras', 'flux1'));
    expect(companionDirFor('vae', root, 'flux1')).toBe(root);
  });
});

describe('resolveCompanions: lora companions', () => {
  it('turns the LoRAs found in the LoRA folder into resolved.loras', async () => {
    await touch(loraDir, 'detail.safetensors');
    await touch(loraDir, 'turbo-4step.safetensors');
    await touch(root, 'test-only-vae.safetensors');

    const result = resolveCompanions(metaWith([VAE, DETAIL, TURBO]), root, root);

    expect(result.issues).toEqual([]);
    expect(result.companionPaths).toEqual({ vae: path.join(root, 'test-only-vae.safetensors') });
    expect(result.loras).toEqual({
      dir: loraDir,
      uses: [{ name: 'detail' }, { name: 'turbo-4step', strength: 0.8 }],
    });
  });

  it('takes the second accepted file name when only that one is there', async () => {
    await touch(loraDir, 'detail.gguf');
    const result = resolveCompanions(metaWith([DETAIL]), root, root);
    expect(result.loras).toEqual({ dir: loraDir, uses: [{ name: 'detail' }] });
  });

  it('a LoRA outside the LoRA folder does not count: it is a missing companion', async () => {
    const modelDir = path.join(root, 'flux');
    await touch(modelDir, 'detail.safetensors');
    await touch(root, 'detail.safetensors');

    const result = resolveCompanions(metaWith([DETAIL]), modelDir, root);

    expect(result.loras).toBeUndefined();
    expect(result.issues).toEqual([
      {
        code: 'missing-companion',
        kind: 'lora',
        expectedNames: DETAIL.fileNames,
        searchedDirs: [loraDir],
        sourceUrl: DETAIL.sourceUrl,
      },
    ]);
  });

  it('keeps the LoRAs it found when another one is missing', async () => {
    await touch(loraDir, 'detail.safetensors');
    const result = resolveCompanions(metaWith([DETAIL, TURBO]), root, root);
    expect(result.loras).toEqual({ dir: loraDir, uses: [{ name: 'detail' }] });
    expect(result.issues.map((i) => i.expectedNames[0])).toEqual(['turbo-4step.safetensors']);
  });

  it('a model without lora companions has no loras field', async () => {
    await touch(root, 'test-only-vae.safetensors');
    const result = resolveCompanions(metaWith([VAE]), root, root);
    expect(result.loras).toBeUndefined();
    expect(result.issues).toEqual([]);
  });

  it('an all-in-one checkpoint has no LoRAs and no issues', () => {
    const result = resolveCompanions(metaWith([DETAIL], { allInOne: true }), root, root);
    expect(result.loras).toBeUndefined();
    expect(result.issues).toEqual([]);
  });

  it('feeds the runner: one folder and one tag per LoRA', async () => {
    await touch(loraDir, 'detail.safetensors');
    await touch(loraDir, 'turbo-4step.safetensors');
    const { loras } = resolveCompanions(metaWith([DETAIL, TURBO]), root, root);

    const plan = planLoras(loras);
    expect(plan?.dir).toBe(loraDir);
    const prompt = withLoraTags('a cat', plan?.uses ?? []);
    expect(prompt.startsWith('a cat')).toBe(true);
    expect(prompt).toContain('<lora:detail:1.0>');
    expect(prompt).toContain('<lora:turbo-4step:0.8>');
  });
});

describe('missingCompanionsFor: lora companions', () => {
  it('lists a LoRA until its file is in the LoRA folder', async () => {
    const meta = metaWith([VAE, DETAIL]);
    await touch(root, 'test-only-vae.safetensors');
    await touch(root, 'detail.safetensors'); // the wrong place: the models folder itself

    expect(missingCompanionsFor(meta, root)).toEqual([DETAIL]);

    await touch(loraDir, 'detail.safetensors');
    expect(missingCompanionsFor(meta, root)).toEqual([]);
  });
});

describe('companionPlaceHint', () => {
  it('names the LoRA folder for a missing LoRA and keeps the given text for the rest', async () => {
    const { issues } = resolveCompanions(metaWith([VAE, DETAIL]), root, root);
    const vae = issues.find((i) => i.kind === 'vae');
    const lora = issues.find((i) => i.kind === 'lora');
    expect(vae && companionPlaceHint(vae, 'Place it in the models folder.')).toBe('Place it in the models folder.');
    expect(lora && companionPlaceHint(lora, 'Place it in the models folder.')).toBe(`Place it in ${loraDir}.`);
  });
});

describe('the image catalogue', () => {
  it('every lora companion has a file name the prompt tag can carry', () => {
    const requirements = [
      ...SD_MODEL_CATALOG.flatMap((profile) => profile.meta.companions ?? []),
      ...Object.values(FAMILY_PRESETS).flatMap((preset) => preset.companions ?? []),
    ].filter((req) => req.kind === 'lora');

    for (const req of requirements) {
      for (const fileName of req.fileNames) {
        const plan = planLoras({ dir: 'loras', uses: [{ name: loraNameOf(fileName), strength: req.strength }] });
        expect(() => withLoraTags('p', plan?.uses ?? [])).not.toThrow();
      }
    }
  });
});
