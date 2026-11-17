import { describe, expect, it } from 'vitest';
import { autoMemoryMoves } from './auto-memory-moves';

describe('autoMemoryMoves (the request as asked vs as planned)', () => {
  it('a request the preflight left alone has no moves', () => {
    expect(autoMemoryMoves({}, {})).toEqual([]);
    expect(autoMemoryMoves({ vaeTiling: true }, { vaeTiling: true })).toEqual([]);
  });

  it('names each switch the plan turned on', () => {
    expect(autoMemoryMoves({}, { offloadToCpu: true })).toEqual(['offload']);
    expect(autoMemoryMoves({}, { clipOnCpu: true })).toEqual(['text-encoder-cpu']);
    expect(autoMemoryMoves({}, { vaeOnCpu: true })).toEqual(['vae-cpu']);
    expect(autoMemoryMoves({}, { vaeTiling: true })).toEqual(['vae-tiling']);
  });

  it('lists several moves in one fixed order', () => {
    const planned = { vaeTiling: true, vaeOnCpu: true, clipOnCpu: true, offloadToCpu: true };
    expect(autoMemoryMoves({}, planned)).toEqual(['offload', 'text-encoder-cpu', 'vae-cpu', 'vae-tiling']);
  });

  it('a switch the caller set itself is not a move', () => {
    expect(autoMemoryMoves({ vaeOnCpu: true }, { vaeOnCpu: true, clipOnCpu: true })).toEqual(['text-encoder-cpu']);
  });

  it('a switch that is off or unset in the plan is not a move', () => {
    expect(autoMemoryMoves({}, { offloadToCpu: false, clipOnCpu: undefined })).toEqual([]);
  });

  it('reads only the four switches of a larger request', () => {
    const asked = { prompt: 'a cat', width: 1024, vaeTiling: false };
    expect(autoMemoryMoves(asked, { ...asked, clipOnCpu: true })).toEqual(['text-encoder-cpu']);
  });
});
