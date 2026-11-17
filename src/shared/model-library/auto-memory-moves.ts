/**
 * The memory-saving moves the local image preflight switches on for a run that
 * needs more memory than the GPU has (X48, X60). The generate answers carry
 * these names so a notice can say what was applied.
 */
export type AutoMemoryMove = 'offload' | 'text-encoder-cpu' | 'vae-cpu' | 'vae-tiling';

/** The engine switches a move stands for (the part of a request this reads). */
export interface MemoryMoveFlags {
  offloadToCpu?: boolean;
  clipOnCpu?: boolean;
  vaeOnCpu?: boolean;
  vaeTiling?: boolean;
}

/** Fixed order: the answer lists the moves the same way on every run. */
const MOVE_FLAGS: ReadonlyArray<readonly [AutoMemoryMove, keyof MemoryMoveFlags]> = [
  ['offload', 'offloadToCpu'],
  ['text-encoder-cpu', 'clipOnCpu'],
  ['vae-cpu', 'vaeOnCpu'],
  ['vae-tiling', 'vaeTiling'],
];

/**
 * The moves applied to one request: every switch that is on in the request as
 * planned and was not on in the request as asked. A switch the caller set
 * itself is the caller's choice, never a move.
 */
export function autoMemoryMoves(asked: MemoryMoveFlags, planned: MemoryMoveFlags): AutoMemoryMove[] {
  return MOVE_FLAGS.filter(([, flag]) => planned[flag] === true && asked[flag] !== true).map(([move]) => move);
}
