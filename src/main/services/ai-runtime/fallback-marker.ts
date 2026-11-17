/**
 * Remembers that a GPU build did not support the card in this machine.
 *
 * The status is recomputed from the card's name on every call, and by its name the card
 * looks fine, so without this the GPU build would be recommended again after a restart.
 * The marker is a FILE in the runtime root: the scan reads folders only, the clean-up after
 * an install removes runtime folders, `.tmp` folders and `.zip` files, and Remove empties the
 * root (marker included: the user starts over).
 */
import fs from 'fs/promises';
import path from 'path';
import type { AiRuntimeBuild } from '@shared/ipc/types/ai-runtime';
import type { AiRuntimeCatalogueEntry } from './catalogue';
import { runtimeFallback, type ResolvedBuild } from './runtime-build';

export const AI_RUNTIME_FALLBACK_MARKER = 'gpu-build-unsupported.json';

export interface RuntimeFallbackMarker {
  /** The GPU build whose self-test failed on the card. */
  build: Exclude<AiRuntimeBuild, 'cpu'>;
  /** The card's name at that time. */
  gpuName: string;
  version: string;
  at: string;
  /** The self-test's message, for the log and for support. */
  detail: string;
}

export interface RuntimeFallbackMarkerInput {
  build: AiRuntimeBuild;
  gpuName: string | null;
  version: string;
  at: string;
  detail: string;
}

/** Pure: a marker from the file's text, or null when it is not one. */
export function parseRuntimeFallbackMarker(text: string): RuntimeFallbackMarker | null {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return null;
  }
  if (typeof raw !== 'object' || raw === null) return null;
  const fields = raw as Record<string, unknown>;
  const build: RuntimeFallbackMarker['build'] | null = fields.build === 'cu126' ? 'cu126' : fields.build === 'cu130' ? 'cu130' : null;
  const gpuName = typeof fields.gpuName === 'string' ? fields.gpuName.trim() : '';
  if (!build || !gpuName) return null;
  const str = (value: unknown): string => (typeof value === 'string' ? value : '');
  return { build, gpuName, version: str(fields.version), at: str(fields.at), detail: str(fields.detail) };
}

export async function readRuntimeFallbackMarker(root: string): Promise<RuntimeFallbackMarker | null> {
  try {
    return parseRuntimeFallbackMarker(await fs.readFile(path.join(root, AI_RUNTIME_FALLBACK_MARKER), 'utf8'));
  } catch {
    return null;
  }
}

/** Nothing is written for the CPU build or without a card name: there would be nothing to compare later. */
export async function writeRuntimeFallbackMarker(root: string, input: RuntimeFallbackMarkerInput): Promise<void> {
  const gpuName = input.gpuName?.trim() ?? '';
  if (input.build === 'cpu' || !gpuName) return;
  const marker: RuntimeFallbackMarker = { build: input.build, gpuName, version: input.version, at: input.at, detail: input.detail };
  await fs.mkdir(root, { recursive: true });
  await fs.writeFile(path.join(root, AI_RUNTIME_FALLBACK_MARKER), JSON.stringify(marker, null, 2), 'utf8');
}

export async function clearRuntimeFallbackMarker(root: string): Promise<void> {
  await fs.rm(path.join(root, AI_RUNTIME_FALLBACK_MARKER), { force: true });
}

/**
 * Pure: the marker counts while the same card is in the machine and the app would still
 * pick the build that failed on it (another card, or another build for this card, ends it).
 */
export function fallbackMarkerApplies(
  marker: RuntimeFallbackMarker | null,
  gpuName: string | null,
  wantedBuild: AiRuntimeBuild,
): marker is RuntimeFallbackMarker {
  return marker !== null && gpuName !== null && marker.gpuName === gpuName.trim() && marker.build === wantedBuild;
}

/** Pure: the recommendation once the marker is taken into account (the CPU build, with the message). */
export function applyFallbackMarker(
  resolved: ResolvedBuild,
  marker: RuntimeFallbackMarker | null,
  gpuName: string | null,
  cpuEntry: AiRuntimeCatalogueEntry,
): ResolvedBuild {
  if (!fallbackMarkerApplies(marker, gpuName, resolved.build)) return resolved;
  const fallback = runtimeFallback('build-unsupported-card', marker.build, gpuName);
  return { build: 'cpu', entry: cpuEntry, variant: 'cpu', reason: fallback.message, fallback };
}
