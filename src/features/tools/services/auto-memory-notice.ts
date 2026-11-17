import type { AutoMemoryMove } from '@shared/model-library/auto-memory-moves';

/** The fields of the generate call's answer the notice reads. */
export interface AutoMemoryResult {
  success: boolean;
  /** Main changed the run by itself so it fits the GPU. */
  autoOffloadEnabled?: boolean;
  /** What main turned on, in main's order; absent when it changed nothing. */
  autoMemoryMoves?: readonly AutoMemoryMove[];
}

/** Each move in plain words, as the rest of the sentence "this run …". */
const MOVE_WORDS: Record<AutoMemoryMove, string> = {
  offload: 'kept parts of the model in system memory',
  'text-encoder-cpu': 'ran the text encoder on the CPU',
  'vae-cpu': 'decoded the image on the CPU',
  'vae-tiling': 'decoded the image in tiles',
};

/** For an answer that says the run was changed but names no move this build knows. */
const NEUTRAL_NOTICE =
  'Memory-saving settings were turned on for this run — it needs more memory than your GPU has (it can be slower, but avoids an out-of-memory crash).';

function joinWithAnd(parts: string[]): string {
  if (parts.length < 2) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
}

/**
 * The AI Tester's notice after main changed a run to fit the GPU; null when it
 * changed nothing. It names what was applied (it used to say "CPU offload" for
 * a tiled decode alone). A tiled decode alone is not notably slower, so only
 * the other moves are called slower.
 */
export function autoMemoryNotice(result: AutoMemoryResult): string | null {
  if (!result.success) return null;
  const given = result.autoMemoryMoves ?? [];
  const known = Object.keys(MOVE_WORDS);
  const moves = Array.from(new Set(given)).filter((move) => known.includes(move));
  if (moves.length === 0) {
    return result.autoOffloadEnabled || given.length > 0 ? NEUTRAL_NOTICE : null;
  }
  const tilingOnly = moves.length === 1 && moves[0] === 'vae-tiling';
  const ending = tilingOnly
    ? 'This avoids running out of memory.'
    : 'It is slower, but it avoids running out of memory.';
  return `To fit your graphics card, this run ${joinWithAnd(moves.map((move) => MOVE_WORDS[move]))}. ${ending}`;
}
