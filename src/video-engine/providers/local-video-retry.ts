import type { VideoGenerationRequest as LocalVideoRequest } from '../../local-video-engine/types';
import type { VideoJobProgress } from '../types';

/** sd-cli's classified failure that a CPU-placement retry can answer. */
export const OUT_OF_MEMORY = 'out-of-memory';

export interface RetryRung {
  flags: Partial<LocalVideoRequest>;
  /** Shown on the job card while the retry runs. */
  label: string;
  /** Only answers an out-of-memory in the VAE decode (tiling doesn't shrink sampling). */
  decodeOnly?: boolean;
}

/**
 * Escalation on out-of-memory, one rung per retry, under the same job (V1):
 * first the decode in tiles on the GPU, then the weights offloaded + the text
 * encoder on the CPU (Wan's umt5 expands to 5.9 GB), still tiling. The VAE is
 * never moved to the CPU automatically: a CPU decode of a default Wan clip
 * took 26–64 GB of commit and hours without finishing on every GPU e2e
 * machine, so that is the user's call, named in the failure message. sd-cli
 * has no option to save or reload the sampled latents, so every retry samples
 * again — the card says so. A rung the request already satisfies is skipped.
 */
export const RETRY_LADDER: readonly RetryRung[] = [
  { flags: { vaeTiling: true }, label: 'decoding in tiles on the GPU', decodeOnly: true },
  {
    flags: { offloadToCpu: true, clipOnCpu: true, vaeTiling: true },
    label: 'weights offloaded, text encoder on the CPU, decoding in tiles',
  },
];

export const DECODE_OOM_GIVE_UP =
  'Ran out of GPU memory decoding the video, even in tiles with the weights offloaded. ' +
  'Decoding on the CPU instead needs tens of GB of RAM and can take hours, so the app does not try it on its own. ' +
  'Try a shorter clip, another aspect ratio or a smaller model.';

function satisfies(request: LocalVideoRequest, rung: Partial<LocalVideoRequest>): boolean {
  return (Object.keys(rung) as Array<keyof LocalVideoRequest>).every((key) => request[key] === rung[key]);
}

export interface LocalVideoFailure {
  /** The request that just failed. */
  request: LocalVideoRequest;
  /** Rungs of RETRY_LADDER used so far. */
  retries: number;
  /** The job's last progress — tells a decode failure from a sampling one. */
  progress?: VideoJobProgress;
  error: string;
  code?: string;
}

export type LocalVideoRetryDecision =
  | {
      kind: 'retry';
      /** Rungs used once this retry is enqueued. */
      retries: number;
      request: LocalVideoRequest;
      flags: Partial<LocalVideoRequest>;
      /** Shown on the job card while the retry runs. */
      note: string;
      stage: string;
    }
  | { kind: 'fail'; error: string; outOfMemory: boolean; stage: string };

/**
 * What to do when sd-cli fails a local video run: the next rung of
 * RETRY_LADDER for an out-of-memory it can still answer, else the failure
 * (the decode give-up message when the decode ran out of memory on the GPU).
 */
export function planLocalVideoRetry(failure: LocalVideoFailure): LocalVideoRetryDecision {
  const { request, progress, error, code } = failure;
  // Out of memory after the last sampling step is the VAE decode; earlier
  // it is sampling, which a tiling-only rung can't help.
  const decodeFailed = progress !== undefined && progress.totalSteps > 0 && progress.step >= progress.totalSteps;
  const outOfMemory = code === OUT_OF_MEMORY;
  const stage = decodeFailed ? 'the decode' : 'sampling';
  if (outOfMemory) {
    let retries = failure.retries;
    while (
      retries < RETRY_LADDER.length &&
      (satisfies(request, RETRY_LADDER[retries].flags) || (RETRY_LADDER[retries].decodeOnly && !decodeFailed))
    ) {
      retries++;
    }
    const rung = RETRY_LADDER[retries];
    if (rung) {
      retries += 1;
      return {
        kind: 'retry',
        retries,
        request: { ...request, ...rung.flags },
        flags: rung.flags,
        stage,
        note:
          `Out of GPU memory in ${stage}. Retry ${retries} of ${RETRY_LADDER.length}: ${rung.label} ` +
          '(sampling runs again, sd-cli cannot keep the sampled frames)',
      };
    }
  }
  return {
    kind: 'fail',
    outOfMemory,
    stage,
    error: outOfMemory && decodeFailed && !request.vaeOnCpu ? DECODE_OOM_GIVE_UP : error,
  };
}
