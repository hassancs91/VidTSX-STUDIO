import { spawn, ChildProcess } from 'child_process';
import { planLoras, withLoraTags } from './lora-args';
import type {
  SdGenerationRequest,
  SdGenerationProgress,
  ResolvedSdModel,
} from './types';
import { classifySdCliFailure, classifySpawnThrow, SdCliError } from './sd-cli-failure';
import { parseSdCliStep } from './sd-cli-progress';
import { logEngine } from '../logging/log-engine';

const log = logEngine.createLogger('SdCliRunner');

export interface SdCliRunOptions {
  sdCliBinaryPath: string;
  resolved: ResolvedSdModel;
  request: SdGenerationRequest;
  outputPath: string;
  requestId: string;
  onProgress: (progress: SdGenerationProgress) => void;
  /** Observes the exact argv handed to sd-cli (the main process logs it). */
  onArgs?: (args: string[]) => void;
}

export interface SdCliRunResult {
  seed: number;
  outputPath: string;
}

let activeProcess: ChildProcess | null = null;

/**
 * Build sd-cli args from a fully-resolved model (absolute model + companion
 * paths) and the request. Pure — exported for unit tests. Companion flags come
 * straight from `resolved.companionPaths`; an all-in-one checkpoint uses `-m`
 * with no companion flags.
 */
export function buildArgs(
  resolved: ResolvedSdModel,
  request: SdGenerationRequest,
  outputPath: string,
): string[] {
  const { defaults } = resolved;
  const useDiffusionModel = Boolean(resolved.useDiffusionModelFlag) && !resolved.allInOne;
  const loras = planLoras(resolved.loras, request);

  const args: string[] = [
    useDiffusionModel ? '--diffusion-model' : '-m', resolved.modelFilePath,
    '-p', withLoraTags(request.prompt, loras?.uses ?? []),
    '-W', String(request.width ?? defaults.width),
    '-H', String(request.height ?? defaults.height),
    '--steps', String(request.steps ?? defaults.steps),
    '--cfg-scale', String(request.cfgScale ?? defaults.cfgScale),
    '--sampling-method', request.sampler ?? defaults.sampler,
    '-o', outputPath,
    '-v',
  ];

  if (request.negativePrompt) {
    args.push('-n', request.negativePrompt);
  }

  if (request.seed !== undefined && request.seed !== -1) {
    args.push('-s', String(request.seed));
  }

  if (request.operation === 'img2img' && request.sourceImagePath) {
    args.push('-i', request.sourceImagePath);
    args.push('--strength', String(request.strength ?? 0.75));
  }

  if (request.schedule) {
    args.push('--scheduler', request.schedule);
  }

  if (request.offloadToCpu) {
    // E2: the pair the plan states. A negative --max-vram keeps that many GiB of VRAM free.
    args.push('--offload-to-cpu', '--max-vram', '-1');
  }

  if (request.clipOnCpu) {
    args.push('--clip-on-cpu');
  }

  if (request.vaeOnCpu) {
    args.push('--vae-on-cpu');
  }

  if (request.vaeTiling) {
    args.push('--vae-tiling');
  }

  if (request.threads !== undefined && request.threads > 0) {
    args.push('-t', String(request.threads));
  }

  if (request.vaePath) {
    args.push('--vae', request.vaePath);
  }

  // One folder for every LoRA of the run; each LoRA and its strength is a tag in the prompt.
  if (loras) {
    args.push('--lora-model-dir', loras.dir);
  }

  if (request.batchCount !== undefined && request.batchCount > 1) {
    args.push('-b', String(request.batchCount));
  }

  // Resolved companion files (absolute paths). All-in-one checkpoints bundle
  // their encoders/VAE, so no companion flags are added for them.
  if (!resolved.allInOne) {
    const { companionPaths } = resolved;
    if (companionPaths.llm) {
      args.push('--llm', companionPaths.llm);
    }
    if (companionPaths.clipL) {
      args.push('--clip_l', companionPaths.clipL);
    }
    if (companionPaths.t5xxl) {
      args.push('--t5xxl', companionPaths.t5xxl);
    }
    if (companionPaths.vae && !request.vaePath) {
      args.push('--vae', companionPaths.vae);
    }
    if (companionPaths.tokenizer) {
      args.push('--tokenizer', companionPaths.tokenizer);
    }
  }

  return args;
}

/**
 * Step progress from one chunk of sd-cli output. Only sampling bars count (see
 * `sd-cli-progress.ts`): the tensor-loading bar, a bare "5/20" and a bare "25%" are not progress.
 */
function parseProgress(
  line: string,
  requestId: string,
): SdGenerationProgress | null {
  const step = parseSdCliStep(line);
  return step ? { requestId, ...step } : null;
}

/**
 * Parse the seed from sd-cli output.
 * Looks for patterns like "seed: 12345" or "Seed: 12345"
 */
function parseSeed(output: string): number {
  const seedMatch = output.match(/seed[:\s]+(\d+)/i);
  if (seedMatch) {
    return parseInt(seedMatch[1], 10);
  }
  return -1;
}

export function runSdCli(options: SdCliRunOptions): Promise<SdCliRunResult> {
  return new Promise((resolve, reject) => {
    const args = buildArgs(options.resolved, options.request, options.outputPath);
    options.onArgs?.(args);
    let fullOutput = '';

    let proc: ChildProcess;
    try {
      proc = spawn(options.sdCliBinaryPath, args, {
        stdio: ['pipe', 'pipe', 'pipe'],
        windowsHide: true,
      });
    } catch (err) {
      // T76: spawn throws synchronously (no 'error' event) for an over-long
      // command line (ENAMETOOLONG) and a few other argument faults.
      const raw = err instanceof Error ? err.message : String(err);
      const commandLineChars = args.reduce((n, a) => n + a.length + 1, options.sdCliBinaryPath.length);
      log.error('sd-cli spawn threw before the process started', {
        requestId: options.requestId,
        error: raw.slice(0, 300),
        commandLineChars,
      });
      reject(new SdCliError(classifySpawnThrow(err), raw.slice(0, 300)));
      return;
    }

    activeProcess = proc;

    proc.stdout?.on('data', (data: Buffer) => {
      const line = data.toString();
      fullOutput += line;

      const progress = parseProgress(line, options.requestId);
      if (progress) {
        options.onProgress(progress);
      }
    });

    proc.stderr?.on('data', (data: Buffer) => {
      const line = data.toString();
      fullOutput += line;

      const progress = parseProgress(line, options.requestId);
      if (progress) {
        options.onProgress(progress);
      }
    });

    proc.on('error', (err) => {
      activeProcess = null;
      const raw = `sd-cli process error: ${err.message}`;
      reject(new SdCliError(classifySdCliFailure(null, raw), raw));
    });

    proc.on('close', (code) => {
      activeProcess = null;

      if (code === 0) {
        resolve({
          seed: parseSeed(fullOutput),
          outputPath: options.outputPath,
        });
      } else {
        const raw = `sd-cli exited with code ${code}: ${fullOutput.slice(-2000)}`;
        reject(new SdCliError(classifySdCliFailure(code, fullOutput), raw));
      }
    });
  });
}

export function killActive(): boolean {
  if (!activeProcess) return false;

  const pid = activeProcess.pid;
  if (!pid) {
    activeProcess = null;
    return false;
  }

  if (process.platform === 'win32') {
    // On Windows, SIGTERM doesn't work reliably — use taskkill
    spawn('taskkill', ['/pid', String(pid), '/f', '/t'], { windowsHide: true });
  } else {
    activeProcess.kill('SIGTERM');
  }

  activeProcess = null;
  return true;
}

export function isRunning(): boolean {
  return activeProcess !== null;
}
