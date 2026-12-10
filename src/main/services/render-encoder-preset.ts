// Which x264 preset a render passes to Remotion. The faster 'veryfast' preset
// is an x264 (CPU) option only: Remotion also hands it to a hardware encoder
// (h264_nvenc rejects "veryfast" and the render dies at its first frame,
// found T09 2026-12-07 with Remotion 4.0.548). So it is passed only when the
// encode is sure to be software: acceleration off, or a CRF set (Remotion
// turns hardware off for any CRF). Otherwise Remotion's own default applies.

import type { RenderHardwareAcceleration } from '../../shared/ipc/types';

export function x264PresetFor(
  codec: string,
  hardwareAcceleration: RenderHardwareAcceleration | undefined,
  crf: number | null | undefined,
): { x264Preset?: 'veryfast' } {
  if (codec !== 'h264') return {};
  const software = (hardwareAcceleration ?? 'disable') === 'disable' || (crf !== null && crf !== undefined);
  return software ? { x264Preset: 'veryfast' } : {};
}
