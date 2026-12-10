import { describe, expect, it } from 'vitest';
import {
  SELFTEST_GPU_FAILED_CODE,
  SELFTEST_UNSUPPORTED_CARD_CODE,
  classifySelftestOutcome,
  parseSelftestLine,
  selftestErrorSignal,
  type SelftestSignal,
} from './selftest-outcome';

/**
 * Protocol lines as `runner.py --selftest` prints them (resources/pipelines/common/protocol.py).
 * FIXTURES: the torch string, the card name and the words "FIXTURE exception text" are made up.
 * The classifier keys on the line's `code`; it never reads a PyTorch sentence (the Python side
 * decides the code, in `gpu_selftest`).
 */
const line = (event: Record<string, unknown>): string => JSON.stringify(event);
const READY = { type: 'ready', torch: '0.0.0+fixture', python: '3.11.15', importSeconds: 1.5 };
const READY_GPU_OP = line({ ...READY, cuda: true, device: 'FIXTURE CARD', vramMb: 8000, gpuOp: true });
const READY_NO_GPU = line({ ...READY, cuda: false, device: 'cpu', vramMb: 0, gpuOp: false });
const READY_WITHOUT_FIELD = line({ ...READY, cuda: false, device: 'cpu', vramMb: 0 });
const ERROR_UNSUPPORTED = line({
  type: 'error',
  code: 'gpu-unsupported-card',
  message: 'This AI runtime build does not support this graphics card. FIXTURE exception text',
});
const ERROR_GPU_FAILED = line({
  type: 'error',
  code: 'gpu-selftest-failed',
  message: 'The AI runtime could not run a test operation on the graphics card. FIXTURE exception text',
});
const ERROR_IMPORT = line({ type: 'error', code: 'import', message: 'The AI runtime is incomplete or damaged (FIXTURE).' });

/** Folds lines the way `runPipelineSelftest` reads the stream: the first ready line, the last error line. */
function signalOf(lines: readonly string[]): SelftestSignal {
  let ready: SelftestSignal['ready'] = null;
  let error: SelftestSignal['error'] = null;
  for (const text of lines) {
    const evt = parseSelftestLine(text);
    if (evt?.type === 'ready' && !ready) ready = evt;
    if (evt?.type === 'error') error = { code: evt.code, message: evt.message };
  }
  return { ready, error };
}

describe('the codes the Python side sends', () => {
  it('are the two the runner knows', () => {
    expect(SELFTEST_UNSUPPORTED_CARD_CODE).toBe('gpu-unsupported-card');
    expect(SELFTEST_GPU_FAILED_CODE).toBe('gpu-selftest-failed');
  });
});

describe('parseSelftestLine', () => {
  it('reads a ready line with its additive gpuOp field', () => {
    expect(parseSelftestLine(READY_GPU_OP)).toMatchObject({ type: 'ready', cuda: true, gpuOp: true });
  });

  it('reads an error line and fills in a missing code or message', () => {
    expect(parseSelftestLine(ERROR_UNSUPPORTED)).toMatchObject({ type: 'error', code: 'gpu-unsupported-card' });
    expect(parseSelftestLine('{"type":"error"}')).toEqual({ type: 'error', code: 'unknown', message: 'unknown error' });
  });

  it('ignores everything that is not a ready or error line', () => {
    expect(parseSelftestLine('Loading torch...')).toBeNull();
    expect(parseSelftestLine('{"type":"stage","name":"import"}')).toBeNull();
    expect(parseSelftestLine('{broken json')).toBeNull();
    expect(parseSelftestLine('')).toBeNull();
  });
});

describe('classifySelftestOutcome', () => {
  it('success with the GPU operation done', () => {
    expect(classifySelftestOutcome('cu126', signalOf(['some library print', READY_GPU_OP]))).toEqual({ kind: 'ok', gpuOp: true });
    expect(classifySelftestOutcome('cu130', signalOf([READY_GPU_OP]))).toEqual({ kind: 'ok', gpuOp: true });
  });

  it('a CUDA build where CUDA is unavailable is its own outcome (the runtime still works, on the CPU)', () => {
    expect(classifySelftestOutcome('cu126', signalOf([READY_NO_GPU]))).toEqual({ kind: 'cuda-unavailable' });
    expect(classifySelftestOutcome('cu130', signalOf([READY_WITHOUT_FIELD]))).toEqual({ kind: 'cuda-unavailable' });
  });

  it('the CPU build passes without a GPU operation', () => {
    expect(classifySelftestOutcome('cpu', signalOf([READY_NO_GPU]))).toEqual({ kind: 'ok', gpuOp: false });
    expect(classifySelftestOutcome('cpu', signalOf([READY_WITHOUT_FIELD]))).toEqual({ kind: 'ok', gpuOp: false });
  });

  it('the unsupported-card code on a GPU build', () => {
    const outcome = classifySelftestOutcome('cu126', signalOf([ERROR_UNSUPPORTED]));
    expect(outcome.kind).toBe('unsupported-card');
    expect(outcome).toMatchObject({ message: expect.stringContaining('FIXTURE exception text') });
    expect(classifySelftestOutcome('cu130', signalOf([ERROR_UNSUPPORTED])).kind).toBe('unsupported-card');
  });

  it('the unsupported-card code never turns the CPU build into a fallback', () => {
    expect(classifySelftestOutcome('cpu', signalOf([ERROR_UNSUPPORTED]))).toMatchObject({ kind: 'failed', code: 'gpu-unsupported-card' });
  });

  it('any other failure stays a failure, with its code', () => {
    expect(classifySelftestOutcome('cu126', signalOf([ERROR_GPU_FAILED]))).toMatchObject({ kind: 'failed', code: 'gpu-selftest-failed' });
    expect(classifySelftestOutcome('cu126', signalOf([ERROR_IMPORT]))).toMatchObject({ kind: 'failed', code: 'import' });
    expect(classifySelftestOutcome('cu126', signalOf([]))).toMatchObject({ kind: 'failed', code: 'exit' });
  });

  it('an error line wins over a ready line, as in the stream reader', () => {
    expect(classifySelftestOutcome('cu126', signalOf([READY_GPU_OP, ERROR_GPU_FAILED])).kind).toBe('failed');
  });

  it('a timeout', () => {
    // What selftest.ts rejects with when it kills the run: an Error carrying `code: 'timeout'`.
    const rejected = Object.assign(new Error('triposr --selftest timed out after 900 s'), { code: 'timeout' });
    expect(classifySelftestOutcome('cu126', selftestErrorSignal(rejected))).toEqual({
      kind: 'timeout',
      message: 'triposr --selftest timed out after 900 s',
    });
  });
});

describe('selftestErrorSignal', () => {
  it('takes the code of a rejected self-test and falls back to "unknown"', () => {
    const coded = Object.assign(new Error('triposr: FIXTURE'), { code: 'gpu-unsupported-card' });
    expect(selftestErrorSignal(coded)).toEqual({ ready: null, error: { code: 'gpu-unsupported-card', message: 'triposr: FIXTURE' } });
    expect(selftestErrorSignal(new Error('plain'))).toEqual({ ready: null, error: { code: 'unknown', message: 'plain' } });
    expect(selftestErrorSignal('text')).toEqual({ ready: null, error: { code: 'unknown', message: 'text' } });
  });
});
