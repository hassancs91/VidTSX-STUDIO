import type { SdCliBuildIdIpc, SdImageCliStatusResponse } from '@shared/ipc/types';

/** The fields of the engine status the row reads. */
export type EngineRowStatus = Pick<
  SdImageCliStatusResponse,
  'installed' | 'outdated' | 'build' | 'downloadBytes' | 'installedBuild' | 'builds'
>;

export type EngineRowStateId = 'checking' | 'installing' | 'installed' | 'missing' | 'update-available';

export interface EngineRowInput {
  /** True until the first status read answers. */
  loading: boolean;
  /** True while an engine download or its install call runs. */
  installing: boolean;
  /** Null when the status could not be read. */
  status: EngineRowStatus | null;
}

/** The quiet second action of the row: install another build than the automatic one. */
export interface EngineBuildChoice {
  build: SdCliBuildIdIpc;
  label: string;
  /** One line that says what the choice is for. */
  hint: string;
  /** Set when the choice replaces an installed engine: the row asks a second time. */
  confirmLabel?: string;
}

export interface EngineRow {
  state: EngineRowStateId;
  /** The tooltip of the engine's name. */
  description: string;
  detail?: string;
  actionLabel?: string;
  choice?: EngineBuildChoice;
}

const BUILD_LABELS: Record<string, string> = { cuda12: 'CUDA 12', vulkan: 'Vulkan' };
const BYTES_PER_MB = 1_000_000;

function megabytes(bytes: number | undefined): number | null {
  if (bytes === undefined || !Number.isFinite(bytes) || bytes <= 0) return null;
  return Math.round(bytes / BYTES_PER_MB);
}

/** "~976 MB" (decimal megabytes, as the engine side writes sizes); null when the size is not known. */
export function formatDownloadSize(bytes: number | undefined): string | null {
  const mb = megabytes(bytes);
  return mb === null ? null : `~${mb} MB`;
}

/** "CUDA 12" / "Vulkan": the label main sends, else the known name, else the id. */
export function engineBuildLabel(id: string, builds?: ReadonlyArray<{ id: string; label: string }>): string {
  return builds?.find((b) => b.id === id)?.label ?? BUILD_LABELS[id] ?? id;
}

function bytesOf(status: EngineRowStatus, id: SdCliBuildIdIpc | undefined): number | undefined {
  if (!id) return status.downloadBytes;
  const listed = status.builds?.find((b) => b.id === id)?.downloadBytes;
  return listed ?? (id === status.build ? status.downloadBytes : undefined);
}

function describe(size: string | null): string {
  const base = 'stable-diffusion.cpp — generates images and video on your GPU. Downloaded once from the official release';
  return size ? `${base} (${size}).` : `${base}.`;
}

function withSize(text: string, size: string | null): string {
  return size ? `${text} · ${size}` : text;
}

/** The Vulkan build by hand, offered where the automatic build is CUDA 12. */
function vulkanChoice(status: EngineRowStatus, state: EngineRowStateId): EngineBuildChoice | undefined {
  if (status.build !== 'cuda12') return undefined;
  // An installed engine is replaced only when it is the in-app CUDA build (never the dev drop-in).
  if (state === 'installed' && status.installedBuild !== 'cuda12') return undefined;

  const mb = megabytes(bytesOf(status, 'vulkan'));
  const choice: EngineBuildChoice = {
    build: 'vulkan',
    label: `Use the ${engineBuildLabel('vulkan', status.builds)} build`,
    hint: `Smaller download${mb === null ? '' : ` (${mb} MB)`}. Slower on NVIDIA cards; use it if the CUDA build does not work.`,
  };
  if (state === 'installed') {
    choice.confirmLabel = `Confirm: replace the ${engineBuildLabel('cuda12', status.builds)} build`;
  }
  return choice;
}

/**
 * Everything the sd-cli row shows, from the engine status: its state, the
 * wording, the download size before the click, and the build choice by hand.
 */
export function engineRowState({ loading, installing, status }: EngineRowInput): EngineRow {
  if (loading) return { state: 'checking', description: describe(null) };

  const autoSize = formatDownloadSize(status?.downloadBytes);
  if (installing) return { state: 'installing', description: describe(autoSize) };

  if (!status) {
    return { state: 'missing', description: describe(null), detail: 'Needed to generate', actionLabel: 'Install' };
  }

  if (status.installed) {
    const other = status.installedBuild && status.build && status.installedBuild !== status.build;
    return {
      state: 'installed',
      description: describe(formatDownloadSize(bytesOf(status, status.installedBuild ?? status.build))),
      detail: other && status.installedBuild ? `${engineBuildLabel(status.installedBuild, status.builds)} build` : undefined,
      choice: vulkanChoice(status, 'installed'),
    };
  }

  if (status.outdated) {
    return {
      state: 'update-available',
      description: describe(autoSize),
      detail: withSize('Update needed to generate', autoSize),
      actionLabel: 'Update',
      choice: vulkanChoice(status, 'update-available'),
    };
  }

  return {
    state: 'missing',
    description: describe(autoSize),
    detail: withSize('Needed to generate', autoSize),
    actionLabel: 'Install',
    choice: vulkanChoice(status, 'missing'),
  };
}
