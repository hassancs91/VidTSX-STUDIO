// Structural tests for TimelinePanel sticky ruler, widened playhead grab strip,
// and empty-space lanes container (1.6.2 Item 7).
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { STUDIO_SCHEMA_VERSION, type StudioProject } from '@shared/types/studio';

vi.mock('../hooks/useRippleMode', () => ({
  useRippleMode: () => ({
    rippleEnabled: false,
    rippleAllTracks: false,
    toggleRipple: () => {},
    toggleAllTracks: () => {},
  }),
}));
vi.mock('../hooks/usePaneSize', () => ({
  usePaneSize: () => ({ size: 132, resizeBy: () => {}, persist: () => {} }),
}));

import { TimelinePanel } from './TimelinePanel';

const project: StudioProject = {
  schemaVersion: STUDIO_SCHEMA_VERSION,
  id: 'p1',
  name: 'Test',
  createdAt: '2026-01-01',
  updatedAt: '2026-01-01',
  settings: { width: 1920, height: 1080, fps: 30, agent: {} },
  assets: [],
  timeline: {
    tracks: [
      { id: 'v1', kind: 'video', name: 'V1', clips: [] },
      { id: 'a1', kind: 'audio', name: 'A1', clips: [] },
    ],
  },
  proposals: [],
  shots: [],
};

describe('TimelinePanel playhead & sticky ruler markup (1.6.2 Item 7)', () => {
  it('renders a sticky top-0 z-20 ruler wrapper, 13px playhead grab strip, sticky head, and flex-1 lanes area', () => {
    const html = renderToStaticMarkup(
      createElement(TimelinePanel, {
        project,
        tl: {
          timeline: project.timeline,
          selectedClipId: null,
          selectedClipIds: [],
          selectedTrackId: null,
          joinTargetId: null,
          activeProposal: null,
          selectedCutId: null,
          canUndo: false,
          canRedo: false,
          dispatch: () => {},
          select: () => {},
          toggleSelect: () => {},
          selectMany: () => {},
          selectTrack: () => {},
          selectJoin: () => {},
          selectCut: () => {},
          undo: () => {},
          redo: () => {},
          removeSelected: () => {},
        } as never,
        playback: {
          playing: false,
          secondsRef: { current: 0 },
          subscribe: () => () => {},
          seek: () => {},
          toggle: () => {},
          pause: () => {},
          play: () => {},
        } as never,
        timeMap: null,
        getThumbnail: () => null,
        getWaveform: () => null,
        rangeIn: null,
        rangeOut: null,
        onRangeChange: () => {},
        onStepSpeed: () => {},
        missingAssetIds: new Set<string>(),
        heightPx: 260,
        joinStatuses: new Map(),
        effectStatuses: new Map(),
        transitionsOpen: false,
        onOpenTransitions: () => {},
      }),
    );

    // Sticky ruler sits on the direct wrapper at z-[25] (above z-20 joins/marquee, below z-30 playhead).
    expect(html).toMatch(/data-timeline-ruler-wrap="true"[^>]*class="[^"]*sticky top-0 z-\[25\]/);
    // Playhead grab strip widened to 13px and kept at z-[5] below clip handles.
    expect(html).toMatch(/data-playhead-grab="true"[^>]*class="[^"]*w-\[13px\][^"]*z-\[5\]/);
    // Playhead red head sticks to top when tracks scroll down.
    expect(html).toMatch(/data-playhead-line="true"[\s\S]*?sticky top-0/);
    // Lanes container fills empty height below the last track.
    expect(html).toMatch(/data-timeline-lanes="true"[^>]*class="[^"]*flex-1/);
  });
});
