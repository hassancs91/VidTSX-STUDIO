import { describe, expect, it, vi } from 'vitest';
import { pictureOnFrame } from './feedback-picture';

/** A preview whose playhead the test moves while the steps run. */
function preview(start: number, frame = 60) {
  const state = { at: start };
  const steps = {
    onFrame: () => state.at === frame,
    goToFrame: vi.fn(() => {
      state.at = frame;
    }),
    settled: vi.fn(async () => {}),
    capture: vi.fn(async () => true),
    discard: vi.fn(async () => {}),
  };
  return { state, steps };
}

describe('pictureOnFrame', () => {
  it('takes one picture when the preview stands on the frame', async () => {
    const { steps } = preview(60);
    expect(await pictureOnFrame(steps)).toBe(true);
    expect(steps.goToFrame).not.toHaveBeenCalled();
    expect(steps.capture).toHaveBeenCalledTimes(1);
    expect(steps.discard).not.toHaveBeenCalled();
  });

  it('goes back to the frame before it takes the picture', async () => {
    const { steps } = preview(90);
    expect(await pictureOnFrame(steps)).toBe(true);
    expect(steps.goToFrame).toHaveBeenCalledTimes(1);
    expect(steps.capture).toHaveBeenCalledTimes(1);
  });

  it('takes no picture while the preview is being moved, then takes it on the frame', async () => {
    const { state, steps } = preview(60);
    steps.settled.mockImplementationOnce(async () => {
      state.at = 75;
    });
    expect(await pictureOnFrame(steps)).toBe(true);
    expect(steps.capture).toHaveBeenCalledTimes(1);
  });

  it('takes it again when the preview moved during the capture', async () => {
    const { state, steps } = preview(60);
    steps.capture.mockImplementationOnce(async () => {
      state.at = 61;
      return true;
    });
    expect(await pictureOnFrame(steps)).toBe(true);
    expect(steps.capture).toHaveBeenCalledTimes(2);
    expect(steps.discard).not.toHaveBeenCalled();
  });

  it('keeps no picture when the preview never stays on the frame', async () => {
    const { state, steps } = preview(60);
    steps.capture.mockImplementation(async () => {
      state.at = 61;
      return true;
    });
    expect(await pictureOnFrame(steps)).toBe(false);
    expect(steps.discard).toHaveBeenCalledTimes(1);
  });

  it('stops when the picture is refused', async () => {
    const { steps } = preview(60);
    steps.capture.mockResolvedValue(false);
    expect(await pictureOnFrame(steps)).toBe(false);
    expect(steps.capture).toHaveBeenCalledTimes(1);
    expect(steps.discard).not.toHaveBeenCalled();
  });
});
