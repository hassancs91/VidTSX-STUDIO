// Main's library-search runtime (LIBRARY_SEARCH_DESIGN.md §4 / §5 / §7 / §10): one object behind the IPC handlers
// and (step d) the agent tools. It owns the engine host, the vector sync and the push events; everything outside
// (the engine, the settings store, the index, the catalog) is injected, so its tests spawn nothing.
// - status: the effective mode (§4), the model's state, the last known vector counts. The first status call of a
//   session with Smart on starts the background sync (it opens the vector file and embeds only what is missing).
// - search: `searchLibrary` with the engine as the semantic ranker; a Smart result short of vectors starts the build.
// - the build after the search model downloads (§5 (3)), a debounced sync after index writes (§5 (2)).
// Constructing it does nothing: no spawn, no model read, no vector read (§7).

import type { LibraryIndexEntry } from '../../../shared/types/asset-library';
import type { LibrarySearchEvent } from '../../../shared/ipc/types/library-search';
import type {
  LibrarySearchChoice,
  LibrarySearchRequest,
  LibrarySearchResult,
  LibrarySearchStatus,
} from '../../../shared/types/library-search';
import type { EmbeddingModelChange } from '../embedding-model-events';
import { resolveSearchMode, searchLibrary } from './library-search';
import type { StoredSearchSettings } from './search-settings';
import type { LibraryReranker, SemanticItem, SemanticRanker } from './types';
import { VectorSync } from './vector-sync';

export interface RuntimeVectors {
  ready: number;
  total: number;
  building: boolean;
}

/** What the runtime needs of the engine host (`LibrarySearchEngine` in the app). */
export interface RuntimeEngine extends SemanticRanker {
  sync(items: SemanticItem[], prune: boolean): Promise<{ ready: number; total: number }>;
  isBuilding(): boolean;
  /** Stops the child and waits for its exit (the model's files are about to be deleted). */
  unload(): Promise<void>;
}

export interface SearchSettingsPatch {
  mode?: LibrarySearchChoice;
  modelId?: string;
}

export interface LibrarySearchRuntimeDeps {
  /** Builds the engine host; `onVectors` receives its build progress. */
  createEngine: (onVectors: (state: RuntimeVectors) => void) => RuntimeEngine;
  loadEntries: () => Promise<LibraryIndexEntry[]>;
  libraryRoot: () => string;
  readSettings: () => StoredSearchSettings;
  writeSettings: (patch: SearchSettingsPatch) => StoredSearchSettings;
  isModelDownloaded: (modelId: string) => boolean;
  /** The catalog's size for a model, or null for an id the catalog does not know. */
  modelBytes: (modelId: string) => number | null;
  emit: (event: LibrarySearchEvent) => void;
  /**
   * Smart + AI rerank (LS-r7): builds the reranker once; `indexVersion` changes on every index write of the current
   * library (the reranker's cache key). Used only for requests with `rerank: true` (the Assets box's settled query).
   */
  createReranker?: (indexVersion: () => string) => LibraryReranker;
  syncDebounceMs?: number;
  onError?: (err: unknown) => void;
}

/** T89: an engine failure that means the model file itself is damaged (onnxruntime could not load it). */
export function isModelLoadFailure(err: unknown): boolean {
  const text = err instanceof Error ? err.message : String(err);
  return /load model from|protobuf parsing failed|invalid_protobuf|invalid model|model file/i.test(text);
}

/** T89: while the search model is known to be damaged, Smart answers Basic without asking the engine. */
const MODEL_BROKEN: SemanticRanker = {
  rank: async () => {
    throw new Error('search model damaged');
  },
};

/** LS-r5: while the search model's files are being deleted, Smart answers Basic — and the engine child is never asked. */
const MODEL_BEING_REMOVED: SemanticRanker = {
  rank: async () => {
    throw new Error('model being removed');
  },
};

export class LibrarySearchRuntime {
  private readonly engine: RuntimeEngine;
  private readonly sync: VectorSync;
  /** The last counts the engine reported, for the (root, model) they belong to. */
  private vectors: { key: string; ready: number; total: number } | null = null;
  /** The model whose before-delete hook ran and whose delete outcome (deleted / delete-failed) has not arrived (LS-r5). */
  private removing: string | null = null;
  private readonly reranker: LibraryReranker | null;
  /** Bumped by every index write of the current library — part of the rerank cache key (LS-r7). */
  private indexGeneration = 0;
  /** T89: the (root, model) key whose model failed to load; no build is retried for it until the model changes. */
  private broken: string | null = null;

  constructor(private readonly deps: LibrarySearchRuntimeDeps) {
    this.engine = deps.createEngine((state) => this.vectorsChanged(state));
    this.reranker = deps.createReranker?.(() => `${deps.libraryRoot()}#${this.indexGeneration}`) ?? null;
    this.sync = new VectorSync({
      engine: this.engine,
      loadEntries: deps.loadEntries,
      enabled: () => this.smartOn(),
      debounceMs: deps.syncDebounceMs,
      onError: (err) => {
        deps.onError?.(err);
        if (isModelLoadFailure(err)) this.markBroken();
      },
    });
  }

  status(): LibrarySearchStatus {
    const s = this.deps.readSettings();
    const modelDownloaded = this.deps.isModelDownloaded(s.modelId);
    const broken = this.isBroken();
    const mode = broken ? 'basic' : resolveSearchMode(s.choice, modelDownloaded).run;
    const known = this.vectors && this.vectors.key === this.keyOf(s.modelId) ? this.vectors : null;
    if (!known && mode !== 'basic' && !this.isBuilding() && !this.isRemoving()) this.buildInBackground();
    return {
      ...(broken ? { modelBroken: true } : {}),
      mode,
      choice: s.choice,
      modelId: s.modelId,
      modelDownloaded,
      modelBytes: this.deps.modelBytes(s.modelId) ?? 0,
      // a broken model builds nothing (the run that found the damage is ending as this is read)
      vectors: { ready: known?.ready ?? 0, total: known?.total ?? 0, building: !broken && this.isBuilding() },
    };
  }

  async search(request: LibrarySearchRequest): Promise<LibrarySearchResult> {
    const removing = this.isRemoving();
    const broken = this.isBroken();
    const result = await searchLibrary(request, {
      loadEntries: this.deps.loadEntries,
      settings: () => {
        const s = this.deps.readSettings();
        return { choice: s.choice, modelId: s.modelId, modelDownloaded: this.deps.isModelDownloaded(s.modelId) };
      },
      semantic: removing ? MODEL_BEING_REMOVED : broken ? MODEL_BROKEN : this.engine,
      // only the Assets box's settled query asks; `searchLibrary` applies it only under the smart-rerank choice
      ...(request.rerank === true && !removing && this.reranker ? { reranker: this.reranker } : {}),
    });
    if (!broken && result.ran === 'basic' && result.degraded && isModelLoadFailure(result.degraded)) {
      this.deps.onError?.(new Error(result.degraded));
      this.markBroken();
    }
    if (!removing && !this.isBroken() && result.vectors && result.vectors.ready < result.vectors.total && !this.isBuilding()) this.buildInBackground();
    return this.isBroken() && result.degraded ? { ...result, degraded: 'search model damaged' } : result;
  }

  /** Stores the patch (an unknown model id is refused), pushes and returns the new status. */
  setSettings(patch: SearchSettingsPatch): LibrarySearchStatus {
    if (patch.modelId !== undefined && this.deps.modelBytes(patch.modelId) === null) {
      throw new Error(`Unknown embedding model: ${patch.modelId}`);
    }
    this.deps.writeSettings(patch);
    return this.pushStatus();
  }

  /** The embedding download / delete handlers' news (`embedding-model-events.ts`). */
  modelChanged(change: EmbeddingModelChange): void {
    if (change.change !== 'downloaded' && change.modelId === this.removing) this.removing = null;
    if (change.modelId !== this.deps.readSettings().modelId) return;
    this.broken = null; // a new download (or a delete) of the model: try it again
    if (change.change === 'downloaded' && this.smartOn()) this.buildInBackground();
    this.pushStatus();
  }

  /** The before-delete hook (`embedding-model-events.ts`, LS-r3): the search model's files are about to go — stop the child first. */
  async beforeModelDelete(modelId: string): Promise<void> {
    if (modelId !== this.deps.readSettings().modelId) return;
    this.removing = modelId;
    await this.engine.unload();
  }

  /** `library-index-events.ts`: a write in the current library → a debounced sync (skipped while Smart is off). */
  indexWritten(root: string): void {
    if (root !== this.deps.libraryRoot()) return;
    this.indexGeneration += 1;
    this.sync.schedule();
  }

  /** T89 + T90: marks the current (library, model) broken and, the first time, tells an open Assets screen. */
  private markBroken(): void {
    const key = this.keyOf(this.deps.readSettings().modelId);
    if (this.broken === key) return;
    this.broken = key;
    this.pushStatus();
  }

  private pushStatus(): LibrarySearchStatus {
    const status = this.status();
    this.deps.emit({ type: 'status', status });
    return status;
  }

  private smartOn(): boolean {
    const s = this.deps.readSettings();
    return !this.isRemoving() && !this.isBroken() && resolveSearchMode(s.choice, this.deps.isModelDownloaded(s.modelId)).run !== 'basic';
  }

  private isRemoving(): boolean {
    return this.removing !== null && this.removing === this.deps.readSettings().modelId;
  }

  private isBroken(): boolean {
    return this.broken !== null && this.broken === this.keyOf(this.deps.readSettings().modelId);
  }

  private isBuilding(): boolean {
    return this.sync.isRunning() || this.engine.isBuilding();
  }

  private keyOf(modelId: string): string {
    return `${this.deps.libraryRoot()}\n${modelId}`;
  }

  private buildInBackground(): void {
    void this.buildAndRecord();
  }

  /** VectorSync never rejects (its errors go to `onError`); a null is a skipped or failed run. */
  private async buildAndRecord(): Promise<void> {
    const counts = await this.sync.buildNow();
    if (counts) this.vectorsChanged({ ...counts, building: this.isBuilding() });
  }

  private vectorsChanged(state: RuntimeVectors): void {
    this.vectors = { key: this.keyOf(this.deps.readSettings().modelId), ready: state.ready, total: state.total };
    this.deps.emit({ type: 'vectors', ready: state.ready, total: state.total, building: state.building });
  }
}
