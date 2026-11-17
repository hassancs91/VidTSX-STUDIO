/**
 * Pure: what one run of the triposr `--selftest` means for the install.
 *
 * On a CUDA build that sees a GPU, the runner runs one small operation on the card
 * (`gpu_selftest` in resources/pipelines/common/protocol.py) and reports it as `gpuOp: true`
 * on the `ready` line. When that operation fails it sends an `error` line instead, with the
 * code `gpu-unsupported-card` (this build has no kernels for this card) or
 * `gpu-selftest-failed` (anything else). The Python side picks the code; nothing here reads
 * a PyTorch sentence.
 */
import type { AiRuntimeBuild } from '@shared/ipc/types/ai-runtime';
import type { ReadyEvent } from './selftest';

export const SELFTEST_UNSUPPORTED_CARD_CODE = 'gpu-unsupported-card';
export const SELFTEST_GPU_FAILED_CODE = 'gpu-selftest-failed';

export interface SelftestErrorLine {
  type: 'error';
  code: string;
  message: string;
}

/** What a self-test run left behind: its `ready` line, or the error it ended with. */
export interface SelftestSignal {
  ready: ReadyEvent | null;
  error: { code: string; message: string } | null;
}

export type SelftestOutcome =
  /** Passed. `gpuOp` is true when the operation ran on the GPU and matched the CPU result. */
  | { kind: 'ok'; gpuOp: boolean }
  /** A GPU build whose torch sees no usable GPU: it passes as before and runs on the CPU. */
  | { kind: 'cuda-unavailable' }
  /** This build cannot run on this card: the install falls back to the CPU build. */
  | { kind: 'unsupported-card'; message: string }
  | { kind: 'timeout'; message: string }
  /** Any other failure: the install fails with this error, as before. */
  | { kind: 'failed'; code: string; message: string };

/** One stdout line of a runner: its `ready` or `error` event, or null for anything else. */
export function parseSelftestLine(line: string): ReadyEvent | SelftestErrorLine | null {
  const text = line.trim();
  if (!text.startsWith('{')) return null;
  try {
    const evt = JSON.parse(text) as { type?: unknown; code?: unknown; message?: unknown };
    if (evt.type === 'ready') return evt as unknown as ReadyEvent;
    if (evt.type === 'error') {
      return {
        type: 'error',
        code: typeof evt.code === 'string' ? evt.code : 'unknown',
        message: typeof evt.message === 'string' ? evt.message : 'unknown error',
      };
    }
  } catch {
    /* not a protocol line */
  }
  return null;
}

/** The signal of a self-test that rejected (selftest.ts puts the protocol code on the error). */
export function selftestErrorSignal(err: unknown): SelftestSignal {
  const message = err instanceof Error ? err.message : String(err);
  const code = err instanceof Error && 'code' in err && typeof err.code === 'string' ? err.code : 'unknown';
  return { ready: null, error: { code, message } };
}

export function classifySelftestOutcome(build: AiRuntimeBuild, signal: SelftestSignal): SelftestOutcome {
  if (signal.error) {
    const { code, message } = signal.error;
    if (code === SELFTEST_UNSUPPORTED_CARD_CODE && build !== 'cpu') return { kind: 'unsupported-card', message };
    if (code === 'timeout') return { kind: 'timeout', message };
    return { kind: 'failed', code, message };
  }
  if (!signal.ready) return { kind: 'failed', code: 'exit', message: 'The self-test ended without a ready line.' };
  if (build !== 'cpu' && !signal.ready.cuda) return { kind: 'cuda-unavailable' };
  return { kind: 'ok', gpuOp: signal.ready.gpuOp === true };
}
