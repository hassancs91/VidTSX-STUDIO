/**
 * E2 — `--max-vram -1` travels with `--offload-to-cpu`, in both runners.
 *
 * Engine master-1106, `--max-vram`: "optional per-device budget in GiB for
 * managed weights and runner buffers during automatic graph-cut execution … a
 * negative value reserves that much free VRAM". So `-1` keeps 1 GiB of VRAM
 * free while the weights sit in system memory. It is sent with
 * `--offload-to-cpu` only: the planner's other flags do not bring it.
 *
 * `-1` is the flag's VALUE, not a flag: the help guard test
 * (`sd-cli-help-flags.test.ts`) only collects literals that start with a letter.
 */
import { describe, expect, it } from 'vitest';
import { buildArgs } from '../local-image-engine/sd-cli-runner';
import type { ResolvedSdModel, SdGenerationRequest } from '../local-image-engine/types';
import { buildVideoArgs } from './video-cli-runner';
import type { ResolvedVideoModel, VideoGenerationRequest } from './types';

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

const WAN: ResolvedVideoModel = {
  modelId: 'wan21-t2v-1.3b-q4',
  modelFilePath: 'C:\\models\\video\\Wan2.1-T2V-1.3B-Q4_0.gguf',
  family: 'wan21',
  defaults: { width: 832, height: 480, frames: 33, fps: 16, steps: 20, cfgScale: 6.0, sampler: 'euler' },
  capabilities: { t2v: true, i2v: false },
  useDiffusionModelFlag: true,
  companionPaths: {
    t5xxl: 'C:\\models\\video\\umt5-xxl-encoder-Q3_K_S.gguf',
    vae: 'C:\\models\\video\\wan_2.1_vae.safetensors',
  },
};

type Flags = Pick<SdGenerationRequest, 'offloadToCpu' | 'clipOnCpu' | 'vaeOnCpu' | 'vaeTiling'>;

function imageArgs(flags: Flags): string[] {
  return buildArgs(FLUX, { operation: 'txt2img', prompt: 'a red fox', ...flags }, 'o.png');
}

function videoArgs(flags: Flags): string[] {
  const request: VideoGenerationRequest = { modelId: WAN.modelId, prompt: 'a lovely cat', ...flags };
  return buildVideoArgs(WAN, request, 'o.webm');
}

const RUNNERS: Array<[string, (flags: Flags) => string[]]> = [
  ['image runner (buildArgs)', imageArgs],
  ['video runner (buildVideoArgs)', videoArgs],
];

/** The planner's other moves, alone and together: none of them brings the budget flag. */
const WITHOUT_OFFLOAD: Flags[] = [
  {},
  { clipOnCpu: true },
  { vaeOnCpu: true },
  { vaeTiling: true },
  { clipOnCpu: true, vaeOnCpu: true, vaeTiling: true },
];

describe.each(RUNNERS)('--max-vram with --offload-to-cpu — %s (E2)', (_name, build) => {
  it('sends --max-vram -1 right after --offload-to-cpu, once', () => {
    const args = build({ offloadToCpu: true });
    const at = args.indexOf('--offload-to-cpu');
    expect(at).toBeGreaterThan(-1);
    expect(args.slice(at, at + 3)).toEqual(['--offload-to-cpu', '--max-vram', '-1']);
    expect(args.filter((a) => a === '--max-vram')).toHaveLength(1);
    expect(args.filter((a) => a === '--offload-to-cpu')).toHaveLength(1);
  });

  it('keeps the pair when the plan also moves the text encoder and tiles the decode', () => {
    const args = build({ offloadToCpu: true, clipOnCpu: true, vaeTiling: true });
    expect(args[args.indexOf('--offload-to-cpu') + 1]).toBe('--max-vram');
    expect(args[args.indexOf('--max-vram') + 1]).toBe('-1');
    expect(args).toContain('--clip-on-cpu');
    expect(args).toContain('--vae-tiling');
  });

  it.each(WITHOUT_OFFLOAD)('sends no --max-vram without offloadToCpu: %j', (flags) => {
    const args = build(flags);
    expect(args).not.toContain('--max-vram');
    expect(args).not.toContain('--offload-to-cpu');
  });
});
