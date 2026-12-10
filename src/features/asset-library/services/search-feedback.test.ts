import { describe, expect, it } from 'vitest';
import type { LibrarySearchMode } from '@shared/types/library-search';
import { searchMarkerTitle } from '@shared/library-search-text';
import { emptyGridMessage, searchMarkerView } from './search-feedback';

const status = (mode: LibrarySearchMode) => ({ mode });
const ran = (mode: LibrarySearchMode) => ({ ran: mode });

describe('searchMarkerView — the chip by the Assets search box (X-L2a)', () => {
  it('shows no chip before the status is read', () => {
    expect(searchMarkerView(null, null)).toBeNull();
  });

  it('shows no chip in Basic mode, with or without an answer', () => {
    expect(searchMarkerView(status('basic'), null)).toBeNull();
    expect(searchMarkerView(status('basic'), ran('basic'))).toBeNull();
  });

  it('reads "Smart" while the mode is Smart and no answer has come back yet', () => {
    expect(searchMarkerView(status('smart'), null)).toEqual({ label: 'Smart', degraded: false });
    expect(searchMarkerView(status('smart-rerank'), null)).toEqual({ label: 'Smart', degraded: false });
  });

  it('reads "Smart" when the search ran with meaning', () => {
    expect(searchMarkerView(status('smart'), ran('smart'))).toEqual({ label: 'Smart', degraded: false });
    expect(searchMarkerView(status('smart-rerank'), ran('smart-rerank'))).toEqual({ label: 'Smart', degraded: false });
    // The rerank step failed, the meaning step still ran: not a fall back to words only.
    expect(searchMarkerView(status('smart-rerank'), ran('smart'))).toEqual({ label: 'Smart', degraded: false });
  });

  it('reads "Basic" when this search fell back to words only', () => {
    expect(searchMarkerView(status('smart'), ran('basic'))).toEqual({ label: 'Basic', degraded: true });
    expect(searchMarkerView(status('smart-rerank'), ran('basic'))).toEqual({ label: 'Basic', degraded: true });
  });
});

describe('emptyGridMessage — the text of an empty Assets grid (X-L2a)', () => {
  it('invites an import when the folder itself is empty', () => {
    expect(emptyGridMessage(false)).toEqual({ kind: 'empty', title: 'No files here yet.' });
  });

  it('says nothing matched when a search or a filter is on', () => {
    const message = emptyGridMessage(true);
    expect(message.kind).toBe('no-match');
    expect(message.title).toBe('No files match.');
    expect(message.title).not.toContain('yet');
    expect(message.kind === 'no-match' ? message.hint : '').toBe('Try other words or clear the filter.');
  });
});

describe('the damaged-model hint on Assets after a restart (T90)', () => {
  // A fresh start with a damaged model: main answers mode Basic + modelBroken.
  const restarted = {
    mode: 'basic' as const,
    choice: 'auto' as const,
    modelId: 'multilingual-e5-small',
    modelDownloaded: true,
    modelBytes: 135_392_016,
    modelBroken: true,
    vectors: { ready: 0, total: 0, building: false },
  };

  it('shows the muted "Basic" chip, whose tooltip says the model is damaged and to download it again', () => {
    expect(searchMarkerView(restarted, null)).toEqual({ label: 'Basic', degraded: true });
    const title = searchMarkerTitle(restarted, null);
    expect(title).toContain('the search model is damaged');
    expect(title).toContain('downloaded again (AI Models)');
    expect(title).not.toContain('building');
  });

  it('keeps the chip after a words-only search answer', () => {
    expect(searchMarkerView(restarted, { ran: 'basic' })).toEqual({ label: 'Basic', degraded: true });
  });
});
