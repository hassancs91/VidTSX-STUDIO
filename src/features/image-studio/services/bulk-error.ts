import type { BulkJobError } from '../types';

/** The longest reason shown on a Bulk row before it is cut (full text on hover/expand). */
export const BULK_ERROR_SHORT_MAX = 90;

const FALLBACK = 'Generation failed';

// Key-shaped tokens a provider might echo back in an error body.
const KEY_PATTERNS: readonly RegExp[] = [
  /\bBearer\s+[^\s"',;)]+/gi,
  /\bsk-[A-Za-z0-9_-]{8,}/g,
  /\bAIza[0-9A-Za-z_-]{20,}/g,
  /\b(?:key|token|api_key|apikey)=[^\s&"',;)]+/gi,
];

// Absolute paths: `C:\…`, `\\server\…`, and POSIX home / temp roots.
const PATH_PATTERN = /(?:[A-Za-z]:[\\/]|\\\\)[^\s"'<>|]+|\/(?:Users|home|tmp|var|private|opt)\/[^\s"'<>|]+/g;

function baseName(path: string): string {
  const trimmed = path.replace(/[.,;:)\]]+$/, '');
  const tail = trimmed.split(/[\\/]/).filter(Boolean).pop() ?? '';
  return `…${tail}${path.slice(trimmed.length)}`;
}

function clean(text: string): string {
  let out = text;
  for (const pattern of KEY_PATTERNS) out = out.replace(pattern, '••••');
  out = out.replace(PATH_PATTERN, baseName);
  return out.replace(/\s+/g, ' ').trim();
}

function firstSentence(text: string): string {
  const match = /^.*?[.!?](?=\s|$)/.exec(text);
  return match ? match[0] : text;
}

/**
 * Turns a failed bulk generation (a result's `error` string or a thrown value)
 * into what its row shows: a short first sentence, plus the whole message for
 * the hover title / expanded view. Local paths shrink to their file name and
 * key-shaped tokens are masked, so neither reaches the screen.
 */
export function formatBulkError(raw: unknown): BulkJobError {
  const text = raw instanceof Error ? raw.message : typeof raw === 'string' ? raw : '';
  const full = clean(text) || FALLBACK;
  const sentence = firstSentence(full);
  const short = sentence.length <= BULK_ERROR_SHORT_MAX
    ? sentence
    : `${sentence.slice(0, BULK_ERROR_SHORT_MAX - 1).trimEnd()}…`;
  return { short, full };
}
