/** The fields of the generate call's answer the notice reads. */
export interface AutoMemoryResult {
  success: boolean;
  /** Main changed the run by itself so it fits the GPU. */
  autoOffloadEnabled?: boolean;
}

const AUTO_MEMORY_NOTICE =
  'Memory-saving settings were turned on for this run — it needs more memory than your GPU has (it can be slower, but avoids an out-of-memory crash).';

/**
 * The AI Tester's notice after main changed a run to fit the GPU; null when it
 * changed nothing. Main reports only THAT it did, not what: the preflight may
 * have moved weights to the CPU or only decoded in tiles, so the text names no
 * single move (it used to say "CPU offload" for a tiled decode alone).
 */
export function autoMemoryNotice(result: AutoMemoryResult): string | null {
  if (!result.success || !result.autoOffloadEnabled) return null;
  return AUTO_MEMORY_NOTICE;
}
