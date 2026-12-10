/**
 * X-I1a — the fit BADGE of an image model is graded on the whole run (main file +
 * text encoders + VAE at the model's default size): for installed models from the
 * file sizes on disk, for catalogue cards from the sizes the profile declares.
 * The generation guard keeps the main-file verdict: a badge never switches a
 * flag on.
 */
import { describe, expect, it, vi } from 'vitest';
import type { InstalledModel } from '@shared/model-library/types';
import type { SdModelProfile } from '../../local-image-engine/model-registry';
import type { ResolvedSdModel, SdModelMeta } from '../../local-image-engine/types';
import type { PreflightHardware } from './system-info';

const FLUX: ResolvedSdModel = {
  modelId: 'flux-schnell-q4',
  modelFilePath: 'D:\\models\\flux1-schnell-q4_0.gguf',
  family: 'flux1',
  defaults: { width: 1024, height: 1024, steps: 4, cfgScale: 1, sampler: 'euler' },
  capabilities: { txt2img: true, img2img: false, reference: false },
  useDiffusionModelFlag: true,
  companionPaths: {
    clipL: 'D:\\models\\clip_l.safetensors',
    t5xxl: 'D:\\models\\t5xxl_fp8_e4m3fn.safetensors',
    vae: 'D:\\models\\ae.safetensors',
  },
};
/** Resolves, but its main file is not on disk any more. */
const LOST: ResolvedSdModel = { ...FLUX, modelId: 'flux-lost', modelFilePath: 'D:\\models\\gone.gguf' };
const MAIN_BYTES = 6_884_606_880;
const CLIP_BYTES = 246_144_152;
const T5_BYTES = 4_893_934_904;
const VAE_BYTES = 335_304_388;
const SIZES: Record<string, number> = {
  [FLUX.modelFilePath]: MAIN_BYTES,
  'D:\\models\\clip_l.safetensors': CLIP_BYTES,
  'D:\\models\\t5xxl_fp8_e4m3fn.safetensors': T5_BYTES,
  'D:\\models\\ae.safetensors': VAE_BYTES,
};

vi.mock('fs/promises', () => ({
  stat: vi.fn(async (p: string) => {
    const size = SIZES[p];
    if (size === undefined) throw new Error(`ENOENT ${p}`);
    return { size };
  }),
}));
vi.mock('../../local-image-engine', () => ({
  imageLocalEngine: {
    getActiveModelId: () => 'flux-schnell-q4',
    tryResolve: (id: string) => (id === 'flux-schnell-q4' ? FLUX : id === 'flux-lost' ? LOST : null),
  },
}));
vi.mock('./sdimage-library', () => ({
  getLastScan: () => ({ installed: [] }),
  scanImageLibrary: async () => ({ installed: [] }),
}));
vi.mock('./system-info', () => ({
  getPreflightHardware: async () => ({ vramGB: 16, ramGB: 32 }),
}));

const {
  evaluateInstalledFit,
  fitFor,
  installedImageFit,
  profileImageFit,
  requirementForInstalled,
  requirementForProfile,
} = await import('./sdimage-preflight');

function hw(vramGB: number | null): PreflightHardware {
  return { vramGB, ramGB: 32 } as PreflightHardware;
}

function installed(id: string): InstalledModel<SdModelMeta> {
  return { id, origin: 'profile', sizeBytes: MAIN_BYTES, meta: { family: 'flux1' } } as unknown as InstalledModel<SdModelMeta>;
}

const LINK = { sourceUrl: 'https://example.invalid/file', sizeLabel: '' };

/** A catalogue card with the same files as FLUX; `t5Bytes` undefined = a size the profile does not declare. */
function card(t5Bytes: number | undefined): SdModelProfile {
  return {
    id: 'flux-card',
    category: 'image',
    name: 'Flux card',
    sizeBytes: MAIN_BYTES,
    sizeLabel: '6.9 GB',
    sourceUrl: LINK.sourceUrl,
    matchFileNames: ['flux1-schnell-q4_0.gguf'],
    meta: {
      family: 'flux1',
      defaults: FLUX.defaults,
      capabilities: FLUX.capabilities,
      useDiffusionModelFlag: true,
      companions: [
        { ...LINK, kind: 'clip_l', fileNames: ['clip_l.safetensors'], sizeBytes: CLIP_BYTES },
        { ...LINK, kind: 't5xxl', fileNames: ['t5xxl_fp8_e4m3fn.safetensors'], sizeBytes: t5Bytes },
        { ...LINK, kind: 'vae', fileNames: ['ae.safetensors'], sizeBytes: VAE_BYTES },
        { ...LINK, kind: 'lora', fileNames: ['speed.safetensors'] },
      ],
    },
  } as SdModelProfile;
}

describe('installedImageFit — the whole-run badge of an installed image model (X-I1a)', () => {
  it('16 GB: the main file alone fits, the whole run puts the text encoder on the CPU', async () => {
    const base = fitFor(requirementForInstalled(installed('flux-schnell-q4')), hw(16));
    expect(['ok', 'tight']).toContain(base.level);

    const fit = await installedImageFit(installed('flux-schnell-q4'), hw(16));
    expect(fit.level).toBe('offload');
    expect(fit.canOffload).toBe(true);
    expect(fit.run).toMatchObject({ fits: true, textEncoderOnCpu: true });
    expect(fit.run?.fullVramGB ?? 0).toBeGreaterThan(16);
    expect(fit.reason).toMatch(/text encoder/i);
  });

  it('48 GB: nothing leaves the GPU and the level stays', async () => {
    const base = fitFor(requirementForInstalled(installed('flux-schnell-q4')), hw(48));
    const fit = await installedImageFit(installed('flux-schnell-q4'), hw(48));
    expect(fit.level).toBe(base.level);
    expect(fit.run).toMatchObject({ fits: true, textEncoderOnCpu: false, vaeOnCpu: false, weightsInRam: false });
  });

  it('VRAM unknown: the main-file verdict, untouched', async () => {
    const fit = await installedImageFit(installed('flux-schnell-q4'), hw(null));
    expect(fit).toEqual(fitFor(requirementForInstalled(installed('flux-schnell-q4')), hw(null)));
    expect(fit.run).toBeUndefined();
  });

  it('a model the engine cannot resolve keeps the main-file verdict', async () => {
    const fit = await installedImageFit(installed('not-there'), hw(16));
    expect(fit).toEqual(fitFor(requirementForInstalled(installed('not-there')), hw(16)));
    expect(fit.run).toBeUndefined();
  });

  it('a main file that cannot be measured keeps the main-file verdict', async () => {
    const fit = await installedImageFit(installed('flux-lost'), hw(16));
    expect(fit).toEqual(fitFor(requirementForInstalled(installed('flux-lost')), hw(16)));
    expect(fit.run).toBeUndefined();
  });
});

describe('the generation guard is not graded with the plan', () => {
  it('evaluateInstalledFit still answers on the main file (no run plan)', async () => {
    const guard = await evaluateInstalledFit(installed('flux-schnell-q4'));
    expect(guard).toEqual(fitFor(requirementForInstalled(installed('flux-schnell-q4')), hw(16)));
    expect(guard.run).toBeUndefined();
    expect(guard.level).not.toBe('offload');
  });
});

describe('profileImageFit — the badge of a catalogue card (X-I1a)', () => {
  it('grades a card from the sizes its profile declares, as the installed row reads', async () => {
    const fit = profileImageFit(card(T5_BYTES), hw(16));
    const row = await installedImageFit(installed('flux-schnell-q4'), hw(16));
    expect(fit.level).toBe('offload');
    expect(fit.run).toEqual(row.run);
  });

  it('keeps the ungraded verdict when a companion declares no size', () => {
    const fit = profileImageFit(card(undefined), hw(16));
    expect(fit).toEqual(fitFor(requirementForProfile(card(undefined)), hw(16)));
    expect(fit.run).toBeUndefined();
  });

  it('VRAM unknown: the ungraded verdict', () => {
    expect(profileImageFit(card(T5_BYTES), hw(null)).run).toBeUndefined();
  });
});
