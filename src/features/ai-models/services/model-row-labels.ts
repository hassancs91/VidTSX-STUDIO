import type { FitResult } from '@shared/model-library/fit';

export interface FitBadgeView {
  label: string;
  tone: 'success' | 'warn' | 'error';
  /** The badge's tooltip: the full, actionable reason. */
  title: string;
  /**
   * Set when a hard floor refuses this machine (T81): the reason, shown as
   * visible text on the row (a tooltip alone never reaches keyboard or touch users).
   */
  detail?: string;
}

/** The fields of a `missing-companion` issue the row reads. */
export interface MissingCompanionInput {
  kind: string;
  expectedNames: string[];
  searchedDirs: string[];
}

export interface MissingCompanionRow {
  key: string;
  /** What is missing, as the row writes it after "Missing". */
  label: string;
  fileName: string;
  /** The folder the file must be in; set for a LoRA, where only that folder counts. */
  folder?: string;
}

/** Per-level badge presentation. `unknown` has no entry: no badge (no scary warning). */
const LEVEL_STYLES: Record<string, { label: string; tone: FitBadgeView['tone'] }> = {
  ok: { label: 'Fits', tone: 'success' },
  tight: { label: 'Tight', tone: 'warn' },
  'low-ram': { label: 'Low RAM', tone: 'warn' },
  offload: { label: 'CPU offload', tone: 'warn' },
  'wont-fit': { label: 'Too big', tone: 'error' },
};

const TILED_DECODE = 'Decodes in tiles on this GPU.';

function withSentence(reason: string, sentence: string): string {
  const text = reason.trim();
  if (!text) return sentence;
  return `${/[.!?]$/.test(text) ? text : `${text}.`} ${sentence}`;
}

/**
 * Label, tone and tooltip of a model row's fit badge; null = no badge. A run
 * that is still over the usable VRAM with every planned move reads "May not
 * fit" ("Too big" stays, it is the stronger word).
 */
export function fitBadgeView(fit: FitResult | undefined): FitBadgeView | null {
  if (!fit) return null;
  const style = LEVEL_STYLES[fit.level];
  if (!style) return null;
  if (fit.refused) {
    return { label: "Can't run here", tone: 'error', title: fit.reason, detail: fit.reason };
  }

  if (fit.run && !fit.run.fits && fit.level !== 'wont-fit') {
    return { label: 'May not fit', tone: 'warn', title: fit.reason };
  }
  const title = fit.level === 'ok' && fit.run?.tiledDecode ? withSentence(fit.reason, TILED_DECODE) : fit.reason;
  return { label: style.label, tone: style.tone, title };
}

/** One "Missing …" line under an installed model. Two missing LoRAs of one model get two keys. */
export function missingCompanionRow(issue: MissingCompanionInput): MissingCompanionRow {
  const fileName = issue.expectedNames[0] ?? '';
  const isLora = issue.kind === 'lora';
  return {
    key: fileName || issue.kind,
    label: isLora ? 'LoRA' : issue.kind,
    fileName,
    folder: isLora ? issue.searchedDirs[0] : undefined,
  };
}

/** The fields of an `incomplete-file` issue the row reads (T84). */
export interface IncompleteFileInput {
  kind: string;
  fileName: string;
  expectedBytes: number;
  actualBytes: number;
}

const INCOMPLETE_LABELS: Record<string, string> = {
  model: 'model file',
  vae: 'VAE',
  llm: 'text encoder',
  clip_l: 'text encoder',
  t5xxl: 'text encoder',
  tokenizer: 'tokenizer',
};

function megabytes(bytes: number): string {
  return `${Math.round(bytes / 1_000_000).toLocaleString('en-US')} MB`;
}

/** One "Incomplete …" line under an installed model: which file, how much of it is there. */
export function incompleteFileRow(issue: IncompleteFileInput): { key: string; label: string; fileName: string; detail: string } {
  return {
    key: `incomplete-${issue.fileName}`,
    label: INCOMPLETE_LABELS[issue.kind] ?? issue.kind,
    fileName: issue.fileName,
    detail: `${megabytes(issue.actualBytes)} of ${megabytes(issue.expectedBytes)}. The download was cut short: download it again.`,
  };
}

/** The row's status word: Ready, Incomplete (a cut-off file) or "Needs N files". */
export function installedStatusLabel(ready: boolean, incompleteCount: number, missingCount: number): string {
  if (ready) return 'Ready';
  if (incompleteCount > 0) return 'Incomplete';
  return `Needs ${missingCount} file${missingCount === 1 ? '' : 's'}`;
}
