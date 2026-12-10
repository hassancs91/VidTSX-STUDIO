import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { LibraryIndexEntry } from '../../../shared/types/asset-library';
import type { LibrarySearchEvent } from '../../../shared/ipc/types/library-search';
import { CORPUS_LIBRARY } from '../library/sound-match-corpus.fixture';
import { LibrarySearchRuntime, isModelLoadFailure, type RuntimeEngine } from './search-runtime';
import type { StoredSearchSettings } from './search-settings';

// T89: with a damaged multilingual-e5-small file, every status poll started a build that failed the same way
// ("building 0 / 0" forever, one warn line per poll) and the raw onnxruntime text reached the tooltip.
const RAW = 'Load model from C:\p\ai-models\embeddings\multilingual-e5-small/onnx/model_quantized.onnx failed:Protobuf parsing failed.';
const ENTRIES: LibraryIndexEntry[] = CORPUS_LIBRARY;

let settings: StoredSearchSettings;
let syncCalls: number;
let rankCalls: number;
let errors: unknown[];
let events: LibrarySearchEvent[];
let engineFails: boolean;

function brokenEngine(): RuntimeEngine {
  return {
    rank: async () => {
      rankCalls += 1;
      throw new Error(RAW);
    },
    sync: async () => {
      syncCalls += 1;
      if (engineFails) throw new Error(RAW);
      return { ready: 3, total: 3 };
    },
    isBuilding: () => false,
    unload: async () => undefined,
  };
}

function make(): LibrarySearchRuntime {
  return new LibrarySearchRuntime({
    createEngine: brokenEngine,
    loadEntries: async () => ENTRIES,
    libraryRoot: () => 'C:/lib',
    readSettings: () => settings,
    writeSettings: () => settings,
    isModelDownloaded: () => true,
    modelBytes: () => 135_392_016,
    emit: (e) => { events.push(e); },
    onError: (err) => { errors.push(err); },
    syncDebounceMs: 5,
  });
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

beforeEach(() => {
  settings = { choice: 'auto', modelId: 'multilingual-e5-small' };
  syncCalls = 0;
  rankCalls = 0;
  errors = [];
  events = [];
  engineFails = true;
});

describe('library search with a damaged search model (T89)', () => {
  it('knows a model-load failure from other engine errors', () => {
    expect(isModelLoadFailure(new Error(RAW))).toBe(true);
    expect(isModelLoadFailure(new Error('spawn EAGAIN'))).toBe(false);
  });

  it('after the failed build, status reports broken (not building) and a second status call starts no build', async () => {
    const rt = make();
    rt.status(); // the first status call starts the build
    await settle();
    expect(syncCalls).toBe(1);
    const status = rt.status();
    expect(status.modelBroken).toBe(true);
    expect(status.mode).toBe('basic');
    expect(status.vectors.building).toBe(false);
    rt.status();
    await settle();
    expect(syncCalls).toBe(1);
    expect(errors).toHaveLength(1); // the engine's detail is logged once
  });

  it('a search while broken runs words only with a plain reason and never asks the engine', async () => {
    const rt = make();
    rt.status();
    await settle();
    const result = await rt.search({ query: 'owl' });
    expect(result.ran).toBe('basic');
    expect(result.degraded).toBe('search model damaged');
    expect(rankCalls).toBe(0);
    rt.indexWritten('C:/lib');
    await new Promise((r) => setTimeout(r, 20));
    expect(syncCalls).toBe(1);
  });

  it('a search that hits the load failure first marks the model broken and hides the raw text', async () => {
    const rt = make();
    const result = await rt.search({ query: 'owl' });
    expect(result.degraded).toBe('search model damaged');
    expect(rt.status().modelBroken).toBe(true);
  });

  it('downloading the model again lifts the mark and builds', async () => {
    const rt = make();
    rt.status();
    await settle();
    engineFails = false;
    rt.modelChanged({ modelId: 'multilingual-e5-small', change: 'downloaded' });
    await settle();
    expect(syncCalls).toBe(2);
    expect(rt.status().modelBroken).toBeUndefined();
  });
});
