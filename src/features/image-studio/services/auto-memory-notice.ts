import type { AutoMemoryMove } from '@shared/model-library/auto-memory-moves';

/** The fields of the generate call's answer the notice reads. */
export interface AutoMemoryResult {
  success: boolean;
  /** What main turned on so the run fits the card, in main's order; absent when it changed nothing. */
  autoMemoryMoves?: readonly AutoMemoryMove[];
}

/** Each move in plain words, as the rest of the sentence "this run …". */
const MOVE_WORDS: Record<AutoMemoryMove, string> = {
  offload: 'kept parts of the model in system memory',
  'text-encoder-cpu': 'ran the text encoder on the CPU',
  'vae-cpu': 'decoded the image on the CPU',
  'vae-tiling': 'decoded the image in tiles',
};

/** For an answer that names only moves this build does not know. */
const NEUTRAL_NOTICE =
  'Memory-saving settings were turned on for this run — it needs more memory than your GPU has (it can be slower, but avoids an out-of-memory crash).';

function joinWithAnd(parts: string[]): string {
  if (parts.length < 2) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * What Images tells the user after main changed a local run to fit the
 * graphics card; null when it changed nothing. The same sentences as the AI
 * Tester's notice, in a copy of its own: features may not import each other.
 * A tiled decode alone is not notably slower, so only the other moves are
 * called slower.
 */
export function autoMemoryNotice(result: AutoMemoryResult): string | null {
  if (!result.success) return null;
  const given = result.autoMemoryMoves ?? [];
  if (given.length === 0) return null;
  const known = Object.keys(MOVE_WORDS);
  const moves = Array.from(new Set(given)).filter((move) => known.includes(move));
  if (moves.length === 0) return NEUTRAL_NOTICE;
  const tilingOnly = moves.length === 1 && moves[0] === 'vae-tiling';
  const ending = tilingOnly
    ? 'This avoids running out of memory.'
    : 'It is slower, but it avoids running out of memory.';
  return `To fit your graphics card, this run ${joinWithAnd(moves.map((move) => MOVE_WORDS[move]))}. ${ending}`;
}
