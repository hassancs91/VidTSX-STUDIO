/**
 * Main's writer for project.json (B5 fix round 1, the verifier's FAIL: closing
 * the editor while another program held project.json lost the edit).
 *
 * The renderer's autosave owns the document while the editor is open; its
 * saves come through `save`. When the editor closes, or the window quits,
 * with changes not yet on disk, the renderer hands the document over
 * (`handOff`, one IPC call) and THIS module owns the write from then on: it
 * retries in the background with backoff for minutes (bounded, logged),
 * independent of the editor's lifecycle. On quit, shutdown `drain`s it for a
 * bounded time; whatever is still held stays in `project.json.tmp`, which
 * the next open recovers (`load` → project-recovery.ts).
 *
 * Every write of one project runs one at a time, in arrival order — a save
 * from a reopened editor is newer than any hand-off, so it supersedes it.
 */

import { logEngine } from '../../../logging/log-engine';
import type { StudioProject } from '../../../shared/types/studio';
import { nodeProjectFs, writeProjectFileWith, type ProjectFs } from './project-file';
import { ProjectChangedOutsideError, changedOutside, keepDiskMark, readDiskMark, sameProjectContent } from './project-disk-state';
import { recoverProjectTmp } from './project-recovery';
import { writeSnapshot } from './snapshot-store';
import { normalizeTags } from '../../../shared/studio/project-tags';
import { migrateProject } from './project-store';
import { getProjectDir, getProjectFilePath } from './studio-paths';

export { nodeProjectFs, type ProjectFs } from './project-file';

export interface ProjectWriterLog {
  info(message: string, context?: Record<string, unknown>): void;
  warn(message: string, context?: Record<string, unknown>): void;
  error(message: string, error?: unknown, context?: Record<string, unknown>): void;
}

export interface ProjectWriterOptions {
  fs?: ProjectFs;
  projectDir?: (id: string) => Promise<string>;
  /** Keeps a dropped unsaved document as a version on an outside change. */
  writeSnapshot?: (project: StudioProject) => Promise<string>;
  log?: ProjectWriterLog;
  /** Waits between background tries of a hand-off; the last value repeats. */
  retryDelaysMs?: number[];
  /** A hand-off stops retrying this long after it arrived (the .tmp stays). */
  giveUpAfterMs?: number;
}

export interface ProjectLoadResult {
  project: StudioProject;
  /** The document came from a hand-off or a `.tmp` — tell the user once. */
  recovered?: true;
  /** The document is not on disk yet — the editor must save it. */
  unsaved?: true;
}

export interface ProjectWriter {
  /** The open editor's save; resolves with the stamped `updatedAt`. Refused
   *  with ProjectChangedOutsideError when project.json was changed by
   *  something else since this app last read or wrote it. */
  save(project: StudioProject): Promise<string>;
  /** Take over an unsaved document from a closing editor. Returns at once. */
  handOff(project: StudioProject): void;
  /** Set the tags of a project no editor has open. `updatedAt` stays, so
   *  tagging does not move the project in the list. Returns the saved tags. */
  setTags(id: string, tags: unknown): Promise<string[]>;
  /** Mark or unmark a closed project as done. `updatedAt` stays unchanged.
   *  Returns the saved `doneAt` ISO timestamp, or undefined when unmarked. */
  setDone(id: string, done: boolean): Promise<string | undefined>;
  /** Open a project: a pending hand-off or a newer `.tmp` wins over project.json. */
  load(id: string): Promise<ProjectLoadResult>;
  /** Quit: retry pending hand-offs now, for at most `timeoutMs`; returns the
   *  ids still unwritten (their `.tmp` is recovered on the next open). */
  drain(timeoutMs: number): Promise<string[]>;
  pendingIds(): string[];
  /** True when project.json is not as this app last read or wrote it. */
  changedOnDisk(id: string): Promise<boolean>;
}

const DEFAULT_RETRY_DELAYS_MS = [1000, 2000, 3000, 5000, 10_000, 15_000, 30_000];
const DEFAULT_GIVE_UP_AFTER_MS = 10 * 60_000;
/** On quit, how long a write already running may take to finish its `.tmp`. */
const DRAIN_SETTLE_MS = 2000;

interface PendingWrite {
  project: StudioProject;
  since: number;
  attempts: number;
  timer: ReturnType<typeof setTimeout> | null;
}

const errorText = (err: unknown) => (err instanceof Error ? err.message : String(err));

export function createProjectWriter(options: ProjectWriterOptions = {}): ProjectWriter {
  const pfs = options.fs ?? nodeProjectFs;
  const projectDir = options.projectDir ?? getProjectDir;
  const saveSnapshot = options.writeSnapshot ?? writeSnapshot;
  const log = options.log ?? logEngine.createLogger('StudioProjectWriter');
  const delays = options.retryDelaysMs?.length ? options.retryDelaysMs : DEFAULT_RETRY_DELAYS_MS;
  const giveUpAfterMs = options.giveUpAfterMs ?? DEFAULT_GIVE_UP_AFTER_MS;

  const pending = new Map<string, PendingWrite>();
  const chains = new Map<string, Promise<void>>();
  let stopping = false;

  /** One write at a time per project, in arrival order. */
  function serialize<T>(id: string, job: () => Promise<T>): Promise<T> {
    const run = (chains.get(id) ?? Promise.resolve()).then(job);
    const tail = run.then(
      () => undefined,
      () => undefined,
    );
    chains.set(id, tail);
    void tail.then(() => {
      if (chains.get(id) === tail) chains.delete(id);
    });
    return run;
  }

  /** Resolves when no write is running, or after `ms` — whichever is first. */
  async function settle(ms: number): Promise<void> {
    if (chains.size === 0 || ms <= 0) return;
    let timer: ReturnType<typeof setTimeout> | null = null;
    await Promise.race([
      Promise.all([...chains.values()]),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, ms);
      }),
    ]);
    if (timer) clearTimeout(timer);
  }

  function take(id: string): PendingWrite | null {
    const entry = pending.get(id) ?? null;
    if (entry?.timer) clearTimeout(entry.timer);
    pending.delete(id);
    return entry;
  }

  async function write(project: StudioProject): Promise<void> {
    await writeProjectFileWith(pfs, await projectDir(project.id), project);
  }

  /** Keep a dropped edit as a version when it actually differs from the file on disk. */
  async function keepDroppedEdit(id: string, dropped: StudioProject): Promise<string | undefined> {
    try {
      const raw = await pfs.readFile(getProjectFilePath(await projectDir(id)));
      const onDisk: unknown = JSON.parse(raw);
      if (sameProjectContent(dropped, onDisk)) return undefined;
    } catch {
      // Unreadable, invalid JSON, or missing on disk: keep the editor's document.
    }
    try {
      return await saveSnapshot(dropped);
    } catch (err) {
      log.warn('Could not keep unsaved project edits as a version', { id, error: errorText(err) });
      return undefined;
    }
  }

  function attempt(id: string, entry: PendingWrite): Promise<void> {
    return serialize(id, async () => {
      if (pending.get(id) !== entry) return; // landed, superseded or taken back
      entry.timer = null;
      entry.attempts += 1;
      // Something else wrote the project after the editor's copy was read:
      // that newer file wins over a closed editor's unsaved edit, which is kept as a version.
      if (await changedOutside(pfs, getProjectFilePath(await projectDir(id)))) {
        pending.delete(id);
        const keptVersion = await keepDroppedEdit(id, entry.project);
        log.warn('Dropped a handed-off project save: project.json was changed outside the Studio', {
          id,
          ...(keptVersion ? { keptVersion } : {}),
        });
        return;
      }
      try {
        await write(entry.project);
        pending.delete(id);
        log.info('Handed-off project save landed', { id, attempts: entry.attempts, afterMs: Date.now() - entry.since });
      } catch (err) {
        if (pending.get(id) !== entry) return;
        const elapsed = Date.now() - entry.since;
        const gone = (err as NodeJS.ErrnoException).code === 'ENOENT'; // the project folder itself
        if (gone || elapsed >= giveUpAfterMs) {
          pending.delete(id);
          log.error('Gave up on a handed-off project save — project.json.tmp is kept for recovery on the next open', err, {
            id,
            attempts: entry.attempts,
            afterMs: elapsed,
          });
          return;
        }
        if (entry.attempts === 1) {
          log.warn('Handed-off project save refused — retrying in the background', { id, error: errorText(err) });
        }
        if (stopping) return;
        const wait = delays[Math.min(entry.attempts - 1, delays.length - 1)];
        entry.timer = setTimeout(() => void attempt(id, entry), Math.min(wait, giveUpAfterMs - elapsed));
      }
    });
  }

  return {
    save(project) {
      // An editor saving this project owns it again: a waiting hand-off is older.
      take(project.id);
      return serialize(project.id, async () => {
        if (await changedOutside(pfs, getProjectFilePath(await projectDir(project.id)))) {
          const keptVersion = await keepDroppedEdit(project.id, project);
          log.warn('Refused a project save: project.json was changed outside the Studio', {
            id: project.id,
            ...(keptVersion ? { keptVersion } : {}),
          });
          throw new ProjectChangedOutsideError(keptVersion);
        }
        const updatedAt = new Date().toISOString();
        await write({ ...project, updatedAt });
        return updatedAt;
      });
    },

    handOff(project) {
      take(project.id);
      const entry: PendingWrite = {
        project: { ...project, updatedAt: new Date().toISOString() },
        since: Date.now(),
        attempts: 0,
        timer: null,
      };
      pending.set(project.id, entry);
      void attempt(project.id, entry);
    },

    async setTags(id, rawTags) {
      const tags = normalizeTags(rawTags);
      const dir = await projectDir(id);
      const withTags = (project: StudioProject): StudioProject => {
        const { tags: _old, ...rest } = project;
        return tags.length > 0 ? { ...rest, tags } : rest;
      };
      return serialize(id, async () => {
        // A closed editor's last save may still be waiting for the file: the
        // tags go into that document, or its write would undo them.
        const waiting = pending.get(id);
        if (waiting) {
          waiting.project = withTags(waiting.project);
          return tags;
        }
        // Edits a lost write left in the .tmp are taken first, as on open.
        const found = await recoverProjectTmp(pfs, dir, id, log);
        if (found.kind === 'loaded') {
          await write(withTags(found.project));
          return tags;
        }
        const raw = JSON.parse(await pfs.readFile(getProjectFilePath(dir))) as StudioProject;
        migrateProject(raw, id); // throws when this is not a usable project
        // The file as it is, with only its tags changed.
        await writeProjectFileWith(pfs, dir, withTags(raw));
        return tags;
      });
    },

    async setDone(id, done) {
      const doneAt = done ? new Date().toISOString() : undefined;
      const dir = await projectDir(id);
      const withDone = (project: StudioProject): StudioProject => {
        const { doneAt: _old, ...rest } = project;
        return doneAt ? { ...rest, doneAt } : rest;
      };
      return serialize(id, async () => {
        // Keep a closing editor's pending hand-off in sync so it cannot undo this.
        const waiting = pending.get(id);
        if (waiting) {
          waiting.project = withDone(waiting.project);
          return doneAt;
        }
        const found = await recoverProjectTmp(pfs, dir, id, log);
        if (found.kind === 'loaded') {
          await write(withDone(found.project));
          return doneAt;
        }
        const raw = JSON.parse(await pfs.readFile(getProjectFilePath(dir))) as StudioProject;
        migrateProject(raw, id);
        await writeProjectFileWith(pfs, dir, withDone(raw));
        return doneAt;
      });
    },

    async load(id) {
      const dir = await projectDir(id);
      const read = async (): Promise<ProjectLoadResult> => {
        const handed = take(id);
        if (handed) {
          log.info('Reopened a project whose save was still pending — the editor owns it again', { id });
          return { project: handed.project, recovered: true, unsaved: true };
        }
        const found = await recoverProjectTmp(pfs, dir, id, log);
        if (found.kind === 'loaded') return { project: found.project, recovered: true, unsaved: true };
        const project = migrateProject(JSON.parse(await pfs.readFile(getProjectFilePath(dir))), id);
        return found.kind === 'finalized' ? { project, recovered: true } : { project };
      };
      return serialize(id, async (): Promise<ProjectLoadResult> => {
        // What is on disk now is what the editor will hold, once it is read
        // and accepted. A file that cannot be read keeps the old mark, so it
        // still counts as changed and the editor's copy is not saved over it.
        const file = getProjectFilePath(dir);
        const mark = await readDiskMark(pfs, file);
        const result = await read();
        // A recovered `.tmp` may just have been renamed over the file.
        keepDiskMark(pfs, file, result.recovered ? await readDiskMark(pfs, file) : mark);
        return result;
      });
    },

    async drain(timeoutMs) {
      const deadline = Date.now() + timeoutMs;
      while (pending.size > 0 && Date.now() < deadline) {
        for (const [id, entry] of pending) {
          if (!entry.timer) continue; // its try is running now
          clearTimeout(entry.timer);
          entry.timer = null;
          void attempt(id, entry);
        }
        await settle(deadline - Date.now());
        if (pending.size > 0) {
          await new Promise<void>((resolve) => setTimeout(resolve, Math.max(0, Math.min(250, deadline - Date.now()))));
        }
      }
      stopping = true;
      for (const entry of pending.values()) {
        if (entry.timer) clearTimeout(entry.timer);
        entry.timer = null;
      }
      await settle(DRAIN_SETTLE_MS);
      const left = [...pending.keys()];
      for (const id of left) {
        log.warn('Quit while a project save was still refused — project.json.tmp is recovered on the next open', { id });
      }
      return left;
    },

    pendingIds: () => [...pending.keys()],

    async changedOnDisk(id) {
      return changedOutside(pfs, getProjectFilePath(await projectDir(id)));
    },
  };
}

/** The app's one writer. */
export const projectWriter = createProjectWriter();
