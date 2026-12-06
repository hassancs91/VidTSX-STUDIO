// T90 (review T05, worker 18): after a restart with a damaged search model the status is
// mode 'basic' + modelBroken, and the Assets chip is hidden — nothing on Assets says why
// Smart stopped or to download the model again.
import { describe, expect, it } from 'vitest';
import type { LibrarySearchStatus } from '@shared/types/library-search';
import { searchMarkerView } from './search-feedback';

describe('Assets chip with a damaged search model (T90)', () => {
  it.fails('shows a chip (words only) when the search model is broken', () => {
    const status = { mode: 'basic', modelBroken: true } as Pick<LibrarySearchStatus, 'mode' | 'modelBroken'>;
    expect(searchMarkerView(status, null)).not.toBeNull();
  });

  it('still shows no chip in plain Basic mode', () => {
    expect(searchMarkerView({ mode: 'basic' }, null)).toBeNull();
  });
});
