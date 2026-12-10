/**
 * A GPU build that cannot run on the card in this machine must not stay installed.
 *
 * The triposr self-test runs one operation on the GPU. When the runner answers "this build
 * does not support this card", the install drops that build, installs the CPU build and
 * leaves a marker in the runtime root, so the status keeps its message after a restart.
 * Every other failure of the self-test fails the install with its own error, as before.
 */
import type { AiRuntimeBuild, AiRuntimeVariant } from '@shared/ipc/types/ai-runtime';
import { getAiRuntimeRoot } from '../../utils/paths';
import { logEngine } from '../../../logging/log-engine';
import { AI_RUNTIME_CATALOGUE, AI_RUNTIME_VERSION } from './catalogue';
import { clearRuntimeFallbackMarker, fallbackMarkerApplies, readRuntimeFallbackMarker, writeRuntimeFallbackMarker } from './fallback-marker';
import { getGpuFacts } from './gpu';
import { resolveRequestedBuild, runtimeBuildCatalogue } from './runtime-build';
import { runPipelineSelftest, type SelftestResult } from './selftest';
import { classifySelftestOutcome, selftestErrorSignal } from './selftest-outcome';

const log = logEngine.createLogger('AiRuntimeCardFallback');

/** The self-test said: this runtime build does not support this graphics card. */
export class AiRuntimeUnsupportedCardError extends Error {
  constructor(
    message: string,
    readonly build: AiRuntimeBuild,
  ) {
    super(message);
    this.name = 'AiRuntimeUnsupportedCardError';
  }
}

export interface CardFallbackInstallOptions {
  variant?: AiRuntimeVariant;
  repair?: boolean;
}

/**
 * The triposr `--selftest` of the build in `python`'s folder. Resolves like
 * `runPipelineSelftest`, plus `gpuOp` (true when the operation ran on the GPU and matched).
 * Throws `AiRuntimeUnsupportedCardError` for the unsupported-card code; any other rejection
 * (a failed operation, a timeout, a broken runtime) passes through unchanged.
 */
export async function selftestOnCard(
  python: string,
  pipelines: string,
  build: AiRuntimeBuild,
): Promise<SelftestResult & { gpuOp: boolean }> {
  let result: SelftestResult;
  try {
    result = await runPipelineSelftest(python, pipelines, 'triposr');
  } catch (err) {
    const failed = classifySelftestOutcome(build, selftestErrorSignal(err));
    if (failed.kind === 'unsupported-card') throw new AiRuntimeUnsupportedCardError(failed.message, build);
    throw err;
  }
  const outcome = classifySelftestOutcome(build, { ready: result.ready, error: null });
  if (outcome.kind === 'cuda-unavailable') {
    log.warn('The GPU build sees no usable GPU: local tools will run on the CPU', { build, device: result.ready.device });
  }
  return { ...result, gpuOp: outcome.kind === 'ok' && outcome.gpuOp };
}

/**
 * Runs `install` and handles the unsupported card around it:
 *  - no slot asked and the marker says the build this card would get does not run on it:
 *    the CPU build is installed directly (no second download of a build known to fail);
 *  - the install ends with `AiRuntimeUnsupportedCardError`: the marker is written and the CPU
 *    build is installed (`install` has already removed its staging folder; the CPU install's
 *    clean-up removes a GPU folder that was in place);
 *  - a GPU build installs and passes: the marker is cleared.
 * An explicit request for the GPU slot is always passed on, so the marker can clear.
 */
export async function installWithCardFallback(
  opts: CardFallbackInstallOptions,
  install: (opts: CardFallbackInstallOptions) => Promise<void>,
): Promise<void> {
  const root = getAiRuntimeRoot();
  const gpu = await getGpuFacts();
  const gpuName = gpu?.name ?? null;
  const catalogue = runtimeBuildCatalogue(AI_RUNTIME_CATALOGUE);

  let request = opts;
  if (opts.variant === undefined) {
    const wanted = resolveRequestedBuild(undefined, gpu, catalogue).build;
    if (fallbackMarkerApplies(await readRuntimeFallbackMarker(root), gpuName, wanted)) {
      log.info('This card is marked as not supported by the GPU build; installing the CPU runtime', { build: wanted, gpu: gpuName });
      request = { ...opts, variant: 'cpu' };
    }
  }

  try {
    await install(request);
  } catch (err) {
    if (!(err instanceof AiRuntimeUnsupportedCardError)) throw err;
    log.warn('The GPU build does not support this card; installing the CPU runtime instead', { build: err.build, gpu: gpuName, detail: err.message });
    await writeRuntimeFallbackMarker(root, {
      build: err.build,
      gpuName,
      version: AI_RUNTIME_VERSION,
      at: new Date().toISOString(),
      detail: err.message,
    });
    await install({ variant: 'cpu' });
    return;
  }

  if (resolveRequestedBuild(request.variant, gpu, catalogue).build !== 'cpu') await clearRuntimeFallbackMarker(root);
}
