// Light and heavy jobs (release-1.6 PLAN step 2, T15), shared by main (which
// schedules by lane) and the Queue screen (which labels each row). A still or
// a builder probe is light: it has its own limit and never waits behind a
// long render. Everything else is heavy, a low-resolution video preview included.

import type { RenderJobKind } from './ipc/types';

export type JobLane = 'heavy' | 'light';

const LIGHT_KINDS: readonly RenderJobKind[] = ['still', 'probe'];

export function laneOfKind(kind: RenderJobKind | undefined): JobLane {
  return kind !== undefined && LIGHT_KINDS.includes(kind) ? 'light' : 'heavy';
}
