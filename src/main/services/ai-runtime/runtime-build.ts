/**
 * Which runtime BUILD a machine gets (plan R2, minimal form, 2.0) — pure functions,
 * unit-tested without Electron.
 *
 * The renderer knows two slots: the GPU runtime (`cu126`) and the CPU runtime (`cpu`).
 * Main picks the build that fills the GPU slot from the card:
 * - RTX 50 cards (Blackwell, sm_120) need the CUDA 13.0 build `cu130`: the cu126 wheels
 *   carry no kernels for them ("no kernel image is available");
 * - every other NVIDIA card keeps `cu126`, by today's rule (`chooseVariant`), unchanged.
 * A build the card needs but the catalogue does not hold (the cu130 zip is not published
 * in 2.0 as shipped) resolves to the CPU runtime, with a message for the user.
 *
 * The cu130 driver floor is the `minDriver` of its catalogue entry. No number is
 * hard-coded here: the research gives only an unverified "about 580".
 */
import type {
  AiRuntimeBuild,
  AiRuntimeFallback,
  AiRuntimeFallbackCode,
  AiRuntimeVariant,
} from '@shared/ipc/types/ai-runtime';
import { AI_RUNTIME_CU130_ENTRY } from './catalogue';
import type { AiRuntimeCatalogueEntry } from './catalogue';
import { chooseVariant, compareDotted } from './preflight';
import type { GpuFacts } from './preflight';

export interface RuntimeBuildCatalogue {
  cu126: AiRuntimeCatalogueEntry;
  cpu: AiRuntimeCatalogueEntry;
  /** null until the CUDA 13.0 zip is published. */
  cu130: AiRuntimeCatalogueEntry | null;
}

/** Today's two entries plus the cu130 slot of catalogue.ts (null in 2.0 as shipped). */
export function runtimeBuildCatalogue(
  base: Pick<RuntimeBuildCatalogue, 'cu126' | 'cpu'>,
  cu130: AiRuntimeCatalogueEntry | null = AI_RUNTIME_CU130_ENTRY,
): RuntimeBuildCatalogue {
  return { cu126: base.cu126, cpu: base.cpu, cu130 };
}

/** GeForce RTX 50 series, desktop and laptop: 5050 … 5090 (Ti, SUPER, D, "Laptop GPU"). */
const RTX_50_NAME_RE = /\bRTX\s*50[5-9]0\b/i;
/** The architecture name, as the professional cards carry it ("RTX PRO 6000 Blackwell"). */
const BLACKWELL_NAME_RE = /\bBlackwell\b/i;

/** True for a card of the RTX 50 generation (Blackwell), by the name nvidia-smi reports. */
export function isRtx50Series(name: string | null | undefined): boolean {
  if (!name) return false;
  return RTX_50_NAME_RE.test(name) || BLACKWELL_NAME_RE.test(name);
}

/** The slot the renderer knows a build by: GPU = `cu126`, CPU = `cpu`. */
export function slotOfBuild(build: AiRuntimeBuild): AiRuntimeVariant {
  return build === 'cpu' ? 'cpu' : 'cu126';
}

const CPU_FOR_NOW = 'The CPU runtime is used for now: local AI tools work, but slowly.';

/** The fallback record + the sentence the user reads. */
export function runtimeFallback(
  code: AiRuntimeFallbackCode,
  wanted: AiRuntimeBuild,
  gpuName: string | null,
): AiRuntimeFallback {
  const card = gpuName ? `Your graphics card (${gpuName})` : 'Your graphics card';
  const message =
    code === 'build-not-available'
      ? `${card} needs a newer AI runtime that is not available yet. ${CPU_FOR_NOW}`
      : `${card} is not supported by the installed AI runtime build. ${CPU_FOR_NOW}`;
  return { wanted, code, message };
}

export interface WantedBuild {
  build: AiRuntimeBuild;
  reason: string;
}

/**
 * What the card needs, whatever the catalogue holds. Today's rule runs first and stays
 * as it is; only a card it sends to `cu126` AND that is an RTX 50 moves to `cu130`.
 */
export function chooseBuild(gpu: GpuFacts | null, cu126MinDriver: string | null): WantedBuild {
  const base = chooseVariant(gpu, cu126MinDriver);
  if (base.variant !== 'cu126' || !gpu || !isRtx50Series(gpu.name)) {
    return { build: base.variant, reason: base.reason };
  }
  const driver = gpu.driverVersion ? ` (driver ${gpu.driverVersion})` : '';
  return { build: 'cu130', reason: `${gpu.name}${driver} needs the CUDA 13.0 runtime.` };
}

export interface ResolvedBuild {
  /** The build to install: always one the catalogue holds. */
  build: AiRuntimeBuild;
  entry: AiRuntimeCatalogueEntry;
  /** The renderer's slot for it. */
  variant: AiRuntimeVariant;
  reason: string;
  /** Set when the card needs a build that cannot be used here and the CPU runtime stands in. */
  fallback: AiRuntimeFallback | null;
}

/** The build this machine installs by default. */
export function resolveRuntimeBuild(gpu: GpuFacts | null, catalogue: RuntimeBuildCatalogue): ResolvedBuild {
  const { build, reason } = chooseBuild(gpu, catalogue.cu126.minDriver);
  if (build !== 'cu130') {
    return { build, entry: catalogue[build], variant: build, reason, fallback: null };
  }
  const entry = catalogue.cu130;
  if (!entry) {
    const fallback = runtimeFallback('build-not-available', 'cu130', gpu?.name ?? null);
    return { build: 'cpu', entry: catalogue.cpu, variant: 'cpu', reason: fallback.message, fallback };
  }
  const driverVersion = gpu?.driverVersion ?? null;
  if (entry.minDriver && driverVersion && compareDotted(driverVersion, entry.minDriver) < 0) {
    return {
      build: 'cpu',
      entry: catalogue.cpu,
      variant: 'cpu',
      reason: `NVIDIA driver ${driverVersion} is older than ${entry.minDriver}; update the driver to use the GPU runtime.`,
      fallback: null,
    };
  }
  return { build: 'cu130', entry, variant: 'cu126', reason, fallback: null };
}

/**
 * The build for an install request. No slot asked → the default. The CPU slot → the CPU
 * build. The GPU slot → on an RTX 50 card its own build (or the CPU fallback); on any
 * other machine `cu126`, not re-checked, as before.
 */
export function resolveRequestedBuild(
  requested: AiRuntimeVariant | undefined,
  gpu: GpuFacts | null,
  catalogue: RuntimeBuildCatalogue,
): ResolvedBuild {
  if (requested === 'cpu') {
    return { build: 'cpu', entry: catalogue.cpu, variant: 'cpu', reason: 'The CPU runtime was chosen.', fallback: null };
  }
  const auto = resolveRuntimeBuild(gpu, catalogue);
  if (requested === undefined || isRtx50Series(gpu?.name)) return auto;
  return { build: 'cu126', entry: catalogue.cu126, variant: 'cu126', reason: 'The GPU runtime was chosen.', fallback: null };
}
