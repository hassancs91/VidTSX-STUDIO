import { describe, it, expect } from 'vitest';
import { x264PresetFor } from './render-encoder-preset';

describe('x264PresetFor', () => {
  it('uses the fast CPU preset when acceleration is off', () => {
    expect(x264PresetFor('h264', 'disable', undefined)).toEqual({ x264Preset: 'veryfast' });
    expect(x264PresetFor('h264', undefined, undefined)).toEqual({ x264Preset: 'veryfast' });
  });

  it('uses it when a CRF forces the CPU encoder', () => {
    expect(x264PresetFor('h264', 'if-possible', 18)).toEqual({ x264Preset: 'veryfast' });
    expect(x264PresetFor('h264', 'if-possible', 0)).toEqual({ x264Preset: 'veryfast' });
  });

  it('leaves it out when a hardware encoder may be picked (nvenc rejects it)', () => {
    expect(x264PresetFor('h264', 'if-possible', undefined)).toEqual({});
    expect(x264PresetFor('h264', 'required', null)).toEqual({});
  });

  it('never sets it for another codec', () => {
    expect(x264PresetFor('h265', 'disable', undefined)).toEqual({});
    expect(x264PresetFor('prores', 'disable', undefined)).toEqual({});
  });
});
