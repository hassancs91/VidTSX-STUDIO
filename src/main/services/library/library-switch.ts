// Starts, stops, continues and cancels a move to another library folder, and
// tells the screens how far it is. The move itself ends at the next app start
// (library-switch-finish.ts).

import fs from 'fs/promises';
import path from 'path';
import { randomUUID } from 'crypto';
import { logEngine } from '../../../logging/log-engine';
import type { LibraryFolderCheck, LibraryFolderState, LibrarySwitchMode } from '../../../shared/types/library-folder';
import { isFolder } from './library-dir';
import { copyLibrary, readCopyMarker, type CopyProgress } from './library-copy';
import { LibraryCopyError, plainCopyError } from './library-copy-errors';
import { checkLibraryFolder, copyPaths } from './library-root-check';
import type { LibrarySwitchPlan, SwitchStore } from './library-switch-plan';

const log = logEngine.createLogger('LibrarySwitch');
const PROGRESS_EVERY_MS = 200;
const NO_PROGRESS: CopyProgress = { filesDone: 0, filesTotal: 0, bytesDone: 0, bytesTotal: 0 };

export interface LibrarySwitchDeps {
  store: SwitchStore;
  currentRoot(): string;
  defaultRoot(): string;
}

export class LibrarySwitchService {
  private readonly listeners = new Set<(state: LibraryFolderState) => void>();
  private progress: CopyProgress = NO_PROGRESS;
  private running: { abort: AbortController; done: Promise<void> } | null = null;
  private starting = false;
  private lastEmit = 0;
  private toldMissing = false;

  constructor(private readonly deps: LibrarySwitchDeps) {}

  onState(listener: (state: LibraryFolderState) => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  state(): LibraryFolderState {
    const root = this.deps.currentRoot();
    const defaultRoot = this.deps.defaultRoot();
    const isDefault = path.relative(root, defaultRoot) === '';
    const plan = this.deps.store.getPlan();
    return {
      root,
      defaultRoot,
      isDefault,
      missing: !isDefault && !isFolder(root),
      change: plan
        ? { mode: plan.mode, to: plan.to, status: plan.status, ...this.progress, ...(plan.error ? { error: plan.error } : {}) }
        : null,
      outcome: this.deps.store.getOutcome(),
    };
  }

  /** The state for a screen that asks. A folder that went missing or came back since is told to every screen. */
  look(): LibraryFolderState {
    const state = this.state();
    if (state.missing !== this.toldMissing) this.emit();
    return state;
  }

  isCopying(): boolean {
    return this.running !== null;
  }

  emit(): void {
    this.lastEmit = Date.now();
    const state = this.state();
    this.toldMissing = state.missing;
    for (const listener of [...this.listeners]) listener(state);
  }

  /** null = the default folder. */
  check(target: string | null): Promise<LibraryFolderCheck> {
    return checkLibraryFolder(target ?? this.deps.defaultRoot(), this.deps.currentRoot());
  }

  async start(target: string | null, mode: LibrarySwitchMode): Promise<void> {
    if (this.starting || this.deps.store.getPlan()) {
      throw new LibraryCopyError('A folder change is already waiting. Finish or cancel it first.');
    }
    this.starting = true;
    try {
      const to = await this.usable(target, mode);
      const isDefault = path.relative(to, this.deps.defaultRoot()) === '';
      const plan: LibrarySwitchPlan = {
        id: randomUUID(),
        mode,
        from: this.deps.currentRoot(),
        to,
        override: isDefault ? null : to,
        status: mode === 'copy' ? 'copying' : 'ready',
      };
      this.progress = NO_PROGRESS;
      this.deps.store.setOutcome(null);
      this.deps.store.setPlan(plan);
      log.info('Library folder change started', { mode, from: plan.from, to: plan.to });
      if (mode === 'copy') this.run(plan);
    } finally {
      this.starting = false;
    }
    this.emit();
  }

  /** Checked again here: the folder can have changed since the dialog showed it. */
  private async usable(target: string | null, mode: LibrarySwitchMode): Promise<string> {
    let found = await this.check(target);
    if (target === null && found.kind === 'missing' && !found.problem) {
      // The default folder is the app's own, so it may be made here.
      await fs.mkdir(this.deps.defaultRoot(), { recursive: true });
      found = await this.check(null);
    }
    if (found.problem) throw new LibraryCopyError(found.problem);
    if (found.kind === 'missing') throw new LibraryCopyError("This folder doesn't exist yet. Create it first.");
    if (mode === 'copy') {
      if (!found.copy) throw new LibraryCopyError('Your library can only be copied into an empty folder.');
      if (found.copy.problem) throw new LibraryCopyError(found.copy.problem);
    }
    return found.path;
  }

  /** Continue a stopped copy. Files already verified are not copied again. */
  resume(): void {
    const plan = this.deps.store.getPlan();
    if (!plan || plan.mode !== 'copy' || plan.status !== 'stopped' || this.running) return;
    const next: LibrarySwitchPlan = { ...plan, status: 'copying' };
    delete next.error;
    this.deps.store.setPlan(next);
    this.deps.store.setOutcome(null);
    this.run(next);
    this.emit();
  }

  /** Stop copying and keep what is done. Resolves once nothing writes any more. */
  async stop(): Promise<void> {
    this.running?.abort.abort();
    await this.running?.done;
  }

  /** Forget the change and delete its copy. The chosen folder and the library stay as they are. */
  async cancel(): Promise<void> {
    await this.stop();
    const plan = this.deps.store.getPlan();
    if (!plan) return;
    if (plan.mode === 'copy') {
      const { staging, journal } = copyPaths(plan.to);
      if (isFolder(staging)) {
        if ((await readCopyMarker(staging)) !== plan.id) {
          throw new LibraryCopyError(`The folder ${path.basename(staging)} isn't the Studio's copy any more. Move it away, then try again.`);
        }
        await fs.rm(staging, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
      }
      await fs.rm(journal, { force: true });
    }
    this.deps.store.setPlan(null);
    this.progress = NO_PROGRESS;
    log.info('Library folder change cancelled', { to: plan.to });
    this.emit();
  }

  outcomeSeen(): void {
    this.deps.store.setOutcome(null);
    this.emit();
  }

  private run(plan: LibrarySwitchPlan): void {
    const abort = new AbortController();
    const done = this.copy(plan, abort.signal).finally(() => {
      this.running = null;
      this.emit();
    });
    this.running = { abort, done };
  }

  private async copy(plan: LibrarySwitchPlan, signal: AbortSignal): Promise<void> {
    const { staging, journal } = copyPaths(plan.to);
    try {
      const result = await copyLibrary({
        from: plan.from, staging, journal, id: plan.id, settle: false, signal,
        onProgress: (progress) => {
          this.progress = progress;
          if (Date.now() - this.lastEmit >= PROGRESS_EVERY_MS) this.emit();
        },
      });
      this.deps.store.setPlan({ ...plan, status: 'ready' });
      log.info('Library copied and verified', {
        to: plan.to, files: result.filesTotal, bytes: result.bytesTotal, links: result.links, unsettled: result.unsettled.length,
      });
    } catch (err) {
      if (signal.aborted) {
        log.info('Library copy stopped', { to: plan.to });
        this.deps.store.setPlan({ ...plan, status: 'stopped' });
        return;
      }
      log.error('Library copy stopped on a problem', err, { to: plan.to });
      this.deps.store.setPlan({ ...plan, status: 'stopped', error: plainCopyError(err) });
    }
  }
}
