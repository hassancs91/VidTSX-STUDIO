import { describe, expect, it } from 'vitest';
import { parseSdCliStep } from './sd-cli-progress';

describe('parseSdCliStep', () => {
  it('reads the sampling bar (seconds per step)', () => {
    expect(parseSdCliStep('  |==========>                                       | 5/20 - 3.20s/it')).toEqual({
      step: 5,
      totalSteps: 20,
      percent: 25,
    });
  });

  it('reads the sampling bar (steps per second)', () => {
    expect(parseSdCliStep('|==============================>                   | 12/20 - 1.52it/s')).toEqual({
      step: 12,
      totalSteps: 20,
      percent: 60,
    });
  });

  it('ignores the tensor-loading bar, which has a byte rate', () => {
    expect(parseSdCliStep('  |###############>                                  | 76/242 - 2.36GB/s')).toBeNull();
    expect(parseSdCliStep('|##################################################| 242/242 - 512.10MB/s')).toBeNull();
  });

  it('reads a "step N/M" line', () => {
    expect(parseSdCliStep('[INFO ] sampling step 3/8')).toEqual({ step: 3, totalSteps: 8, percent: 38 });
  });

  it('reads a bar that carries no rate at all', () => {
    expect(parseSdCliStep('  |=========================>                        | 2/4')).toEqual({
      step: 2,
      totalSteps: 4,
      percent: 50,
    });
  });

  it('takes the last redraw in a chunk', () => {
    const chunk = '\r  |==>     | 1/20 - 3.10s/it\r  |====>   | 2/20 - 3.05s/it';
    expect(parseSdCliStep(chunk)).toEqual({ step: 2, totalSteps: 20, percent: 10 });
  });

  it('prefers the sampling bar over a loading bar in the same chunk', () => {
    const chunk = '  |####| 242/242 - 1.90GB/s\n  |=>  | 1/4 - 9.80s/it';
    expect(parseSdCliStep(chunk)).toEqual({ step: 1, totalSteps: 4, percent: 25 });
  });

  it('does not take other numbers for progress', () => {
    expect(parseSdCliStep('[DEBUG] loading tensors from D:/models/sd15/part 1/2')).toBeNull();
    expect(parseSdCliStep('[INFO ] using 85% of the free VRAM')).toBeNull();
    expect(parseSdCliStep('[INFO ] generating image: 1/1 - seed 42')).toBeNull();
    expect(parseSdCliStep('')).toBeNull();
  });

  it('drops a bar that cannot be a step count', () => {
    expect(parseSdCliStep('|====| 0/0 - 0.00s/it')).toBeNull();
    expect(parseSdCliStep('|====| 21/20 - 1.00s/it')).toBeNull();
  });
});
