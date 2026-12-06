// T90 (review T05, worker 18): when the runtime marks the search model broken, an open Assets
// screen is never told — no 'status' event is pushed, so its marker keeps the start-up status
// ("Smart (auto) … vectors building 0 / 0") next to "the search model is damaged".
import { beforeEach, describe, expect, it } from 'vitest';
import type { LibrarySearchEvent } from '../../../shared/ipc/types/library-search';
import { CORPUS_LIBRARY } from '../library/sound-match-corpus.fixture';
import { LibrarySearchRuntime, type RuntimeEngine } from './search-runtime';
import type { StoredSearchSettings } from './search-settings';

const RAW = 'Load model from C:\\p\\ai-models\\embeddings\\multilingual-e5-small/onnx/model_quantized.onnx failed:Protobuf parsing failed.';

let events: LibrarySearchEvent[];
const settings: StoredSearchSettings = { choice: 'auto', modelId: 'multilingual-e5-small' };

function make(): LibrarySearchRuntime {
  const engine: RuntimeEngine = {
    rank: async () => { throw new Error(RAW); },
    sync: async () => { throw new Error(RAW); },
    isBuilding: () => false,
    unload: async () => undefined,
  };
  return new LibrarySearchRuntime({
    createEngine: () => engine,
    loadEntries: async () => CORPUS_LIBRARY,
    libraryRoot: () => 'C:/lib',
    readSettings: () => settings,
    writeSettings: () => settings,
    isModelDownloaded: () => true,
    modelBytes: () => 135_392_016,
    emit: (e) => { events.push(e); },
    onError: () => undefined,
    syncDebounceMs: 5,
  });
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 20; i += 1) await Promise.resolve();
};

beforeEach(() => {
  events = [];
});

describe('a damaged search model reaches an open Assets screen (T90)', () => {
  it('the failed build pushes a status event that says the model is broken', async () => {
    const rt = make();
    rt.status(); // the screen's first read: Smart, building — starts the build that fails
    await settle();
    const pushed = events.filter((e): e is Extract<LibrarySearchEvent, { type: 'status' }> => e.type === 'status');
    expect(pushed.at(-1)?.status.modelBroken).toBe(true);
  });

  it('a search that first hits the load failure pushes the broken status', async () => {
    const rt = make();
    await rt.search({ query: 'owl' });
    const pushed = events.filter((e): e is Extract<LibrarySearchEvent, { type: 'status' }> => e.type === 'status');
    expect(pushed.at(-1)?.status.modelBroken).toBe(true);
  });
});

describe('the broken-status push, once (T90 fix)', () => {
  it('pushes the broken status once, not building, however often the screen asks', async () => {
    const rt = make();
    rt.status();
    await settle();
    await rt.search({ query: 'owl' });
    rt.status();
    await settle();
    const pushed = events.filter((e): e is Extract<LibrarySearchEvent, { type: 'status' }> => e.type === 'status');
    expect(pushed).toHaveLength(1);
    expect(pushed[0].status.mode).toBe('basic');
    expect(pushed[0].status.vectors.building).toBe(false);
  });
});
