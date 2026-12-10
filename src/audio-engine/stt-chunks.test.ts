// T87: long audio is cut into pieces Whisper can hear (at most 30 s), at quiet spots.
import { describe, expect, it } from 'vitest';
import { offsetSegments, planAudioPieces } from './stt-chunks';

const SR = 16000;

describe('planAudioPieces', () => {
  it('keeps a short file in one piece', () => {
    expect(planAudioPieces(new Float32Array(SR * 10), SR)).toEqual([{ start: 0, end: SR * 10 }]);
    expect(planAudioPieces(new Float32Array(0), SR)).toEqual([{ start: 0, end: 0 }]);
  });

  it('covers a long file end to end in pieces of at most 30 s', () => {
    const pieces = planAudioPieces(new Float32Array(SR * 125), SR);
    expect(pieces[0].start).toBe(0);
    expect(pieces[pieces.length - 1].end).toBe(SR * 125);
    for (let k = 0; k < pieces.length; k++) {
      expect(pieces[k].end - pieces[k].start).toBeLessThanOrEqual(SR * 30);
      if (k > 0) expect(pieces[k].start).toBe(pieces[k - 1].end);
    }
  });

  it('cuts at the quiet spot in the last 5 s of the window, not in the middle of speech', () => {
    const samples = new Float32Array(SR * 40).fill(0.5);
    samples.fill(0, Math.floor(SR * 27), Math.floor(SR * 27.1)); // a pause at 27 s
    const [first] = planAudioPieces(samples, SR);
    expect(first.end / SR).toBeGreaterThanOrEqual(27);
    expect(first.end / SR).toBeLessThanOrEqual(27.1);
  });
});

describe('offsetSegments', () => {
  it('shifts start and end by the piece offset', () => {
    expect(offsetSegments([{ start: 1, end: 2.5, text: 'hi' }], 30)).toEqual([{ start: 31, end: 32.5, text: 'hi' }]);
  });
});
