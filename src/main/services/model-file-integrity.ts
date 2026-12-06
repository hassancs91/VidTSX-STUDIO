/**
 * Cut-off model files (T84): a catalogue file shorter than its known size is
 * flagged by the library scan, and the message a user reads names the file.
 */
import { statSync } from 'fs';
import path from 'path';
import type { ModelIssue } from '@shared/model-library/types';

export type IncompleteFileIssue = Extract<ModelIssue, { code: 'incomplete-file' }>;

/**
 * T84: a catalogue file shorter than its known size is a cut-off download. Only
 * the preferred name is checked (that is the file the catalogue size belongs to),
 * and only "shorter": a longer file is not truncated, and a catalogue size that is
 * a little off must never lock out a good file.
 */
export function incompleteFileIssue(
  kind: string,
  filePath: string,
  expectedBytes: number | undefined,
  preferredName: string,
): IncompleteFileIssue | null {
  if (!expectedBytes || path.basename(filePath).toLowerCase() !== preferredName.toLowerCase()) return null;
  let actualBytes: number;
  try {
    actualBytes = statSync(filePath).size;
  } catch {
    return null;
  }
  if (actualBytes >= expectedBytes) return null;
  return { code: 'incomplete-file', kind, fileName: path.basename(filePath), filePath, expectedBytes, actualBytes };
}

const KIND_WORDS: Record<string, string> = {
  model: 'model',
  vae: 'VAE',
  llm: 'text encoder',
  clip_l: 'text encoder',
  t5xxl: 'text encoder',
  tokenizer: 'tokenizer',
};

/** The plain message for a cut-off file (T84): which file, and what to do. */
export function incompleteFileMessage(
  modelName: string,
  issue: { kind: string; fileName: string },
): string {
  const word = KIND_WORDS[issue.kind] ?? issue.kind;
  return `${modelName}: the ${word} file "${issue.fileName}" is incomplete (the download was cut short). ` +
    `Use "Download again" on the AI page's Image tab.`;
}

