// Review T05 (worker 16, GPU machine 2026-12-06) -> fix task T89.
// With a truncated multilingual-e5-small model in the real app, the Assets search
// marker read "Basic" and its tooltip carried onnxruntime's raw text, path included.
import { describe, expect, it } from 'vitest';
import type { LibrarySearchResult, LibrarySearchStatus } from './types/library-search';
import { searchMarkerTitle } from './library-search-text';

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
  // Expected failure until T89: the tooltip must be plain words, no engine text or path.
  it.fails('the tooltip carries no raw engine text or file path', () => {
    const title = searchMarkerTitle(status, result);
    expect(title).not.toMatch(/Protobuf|onnx|[A-Za-z]:\\/);
  });

  it('today the raw text is in the tooltip (the failure is for the right reason)', () => {
    expect(searchMarkerTitle(status, result)).toContain('Protobuf parsing failed');
  });
});
