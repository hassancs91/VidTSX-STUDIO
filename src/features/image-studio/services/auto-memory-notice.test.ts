import { describe, expect, it } from 'vitest';
import type { AutoMemoryMove } from '@shared/model-library/auto-memory-moves';
import { autoMemoryNotice } from './auto-memory-notice';

const START = 'To fit your graphics card, this run';
const SLOWER = 'It is slower, but it avoids running out of memory.';
const NEUTRAL =
  'Memory-saving settings were turned on for this run — it needs more memory than your GPU has (it can be slower, but avoids an out-of-memory crash).';

const notice = (moves: AutoMemoryMove[]) => autoMemoryNotice({ success: true, autoMemoryMoves: moves });

describe('autoMemoryNotice — Images says when main changed a run to fit the graphics card (X-I1b)', () => {
  it('says nothing when the call failed or main changed nothing', () => {
    expect(autoMemoryNotice({ success: false })).toBeNull();
    expect(autoMemoryNotice({ success: false, autoMemoryMoves: ['offload'] })).toBeNull();
    expect(autoMemoryNotice({ success: true })).toBeNull();
    expect(notice([])).toBeNull();
  });

  it('names the one move that was applied, in plain words', () => {
    expect(notice(['offload'])).toBe(`${START} kept parts of the model in system memory. ${SLOWER}`);
    expect(notice(['text-encoder-cpu'])).toBe(`${START} ran the text encoder on the CPU. ${SLOWER}`);
    expect(notice(['vae-cpu'])).toBe(`${START} decoded the image on the CPU. ${SLOWER}`);
  });

  it('does not call a run slower when it was only decoded in tiles', () => {
    expect(notice(['vae-tiling'])).toBe(`${START} decoded the image in tiles. This avoids running out of memory.`);
    expect(notice(['vae-tiling', 'vae-tiling'])).toBe(
      `${START} decoded the image in tiles. This avoids running out of memory.`,
    );
  });

  it('joins several moves with commas and "and", in the order main gives them', () => {
    expect(notice(['text-encoder-cpu', 'vae-tiling'])).toBe(
      `${START} ran the text encoder on the CPU and decoded the image in tiles. ${SLOWER}`,
    );
    expect(notice(['offload', 'text-encoder-cpu', 'vae-cpu'])).toBe(
      `${START} kept parts of the model in system memory, ran the text encoder on the CPU and decoded the image on the CPU. ${SLOWER}`,
    );
    expect(notice(['offload', 'text-encoder-cpu', 'vae-cpu', 'vae-tiling'])).toBe(
      `${START} kept parts of the model in system memory, ran the text encoder on the CPU, decoded the image on the CPU and decoded the image in tiles. ${SLOWER}`,
    );
  });

  it('falls back to the neutral sentence for a move it does not know', () => {
    // A move a newer main may add: the run was changed, so the user is still told.
    expect(notice(['something-new' as AutoMemoryMove])).toBe(NEUTRAL);
  });
});
