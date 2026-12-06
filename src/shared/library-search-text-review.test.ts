// Review T05 (worker 16, GPU machine 2026-12-06) -> fix task T89.
// With a truncated multilingual-e5-small model in the real app, the Assets search
// marker read "Basic" and its tooltip carried onnxruntime's raw text, path included.
import { describe, expect, it } from 'vitest';
import type { LibrarySearchResult, LibrarySearchStatus } from './types/library-search';
import { plainDegradedReason, searchMarkerTitle } from './library-search-text';

const RAW =
  'Load model from C:\\vidtsx\\profile\\ai-models\\embeddings\\multilingual-e5-small/onnx/model_quantized.onnx failed:Protobuf parsing failed.';

const status: LibrarySearchStatus = {
  mode: 'smart',
  choice: 'auto',
  modelId: 'multilingual-e5-small',
  modelDownloaded: true,
  modelBytes: 135392016,
  vectors: { ready: 0, total: 0, building: true },
};
const result: LibrarySearchResult = { ran: 'basic', requested: 'smart', candidates: [], poolSize: 0, degraded: RAW };

describe('Assets search marker with a broken search model (review T05 -> T89)', () => {
  // Fixed by T89: plain words, no engine text or path.
  it('the tooltip carries no raw engine text or file path', () => {
    const title = searchMarkerTitle(status, result);
    expect(title).not.toMatch(/Protobuf|onnx|[A-Za-z]:\\/);
  });

  it('a broken model says so in plain words, not "building 0 / 0"', () => {
    const title = searchMarkerTitle({ ...status, mode: 'basic', modelBroken: true, vectors: { ready: 0, total: 0, building: false } }, result);
    expect(title).toContain('the search model is damaged');
    expect(title).toContain('downloaded again');
    expect(title).not.toContain('building');
  });
});

describe('plainDegradedReason (T89)', () => {
  it('keeps the known plain reasons and hides anything else', () => {
    expect(plainDegradedReason('search timed out (2.5 s)')).toBe('search timed out (2.5 s)');
    expect(plainDegradedReason('model loading')).toBe('model loading');
    expect(plainDegradedReason(RAW)).toBe('the search engine had a problem');
  });
});
