import { createContext, useContext, useState, useEffect, useCallback, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { RenderJobPriority, RenderQueueJob, RenderPhase } from '@shared/ipc/types';
import type { AddJobOptions } from '../types';
import { readQueuePages } from '../services/queue-pages';
import { createRendererLogger } from '@renderer/utils/logger';
import { toUserMessage } from '@shared/errors';

const log = createRendererLogger('render-queue');

// The Queue screen's view of the main-process render queue (release-1.6 PLAN
// step 1). Main owns the jobs, starts them and saves them; this context only
// shows what main sends and passes commands back. No scheduling happens here.

interface ProgressData {
  percent: number;
  phase: RenderPhase;
  framesRendered?: number;
  totalFrames?: number;
  message?: string;
}

export type QueueLoadState = 'loading' | 'ready' | 'error';

interface RenderQueueContextValue {
  /** The rows on the pages shown so far, in screen order. */
  jobs: RenderQueueJob[];
  /** Rows in the whole queue (more than `jobs` when pages are left to show). */
  total: number;
  /** The whole queue is paused (T18). */
  paused: boolean;
  /** Pause or resume the whole queue. */
  setPaused: (paused: boolean) => Promise<void>;
  /** Show the next page of rows. */
  loadMore: () => void;
  activeJob: RenderQueueJob | null;
  activeCount: number;
  loadState: QueueLoadState;
  /** A plain message from the last command that main refused, if any. */
  notice: string | null;
  dismissNotice: () => void;
  reload: () => void;
  addJob: (options: AddJobOptions) => Promise<void>;
  cancelJob: (id: string) => Promise<void>;
  retryJob: (id: string) => Promise<void>;
  moveJob: (id: string, direction: 'up' | 'down') => Promise<void>;
  setJobPriority: (id: string, priority: RenderJobPriority) => Promise<void>;
  /** Start now (T19): a waiting job starts at once, over the limit and on a paused queue. */
  startJobNow: (id: string) => Promise<void>;
  /** Pause / resume one running render (T20). */
  pauseJob: (id: string) => Promise<void>;
  resumeJob: (id: string) => Promise<void>;
  clearCompleted: () => void;
  openFile: (outputPath: string) => Promise<void>;
  openFolder: (outputPath: string) => Promise<void>;
  // Progress subscription (ref-based, no re-renders on progress ticks)
  subscribeProgress: (callback: () => void) => () => void;
  getJobProgress: (jobId: string) => ProgressData | null;
}

const RenderQueueContext = createContext<RenderQueueContextValue | null>(null);

/** How often the view re-reads the queue, so a missed event heals by itself. */
const RESYNC_MS = 30_000;

export function RenderQueueProvider({ children }: { children: ReactNode }) {
  const [jobs, setJobs] = useState<RenderQueueJob[]>([]);
  const [total, setTotal] = useState(0);
  const [paused, setPausedState] = useState(false);
  const pagesRef = useRef(1);
  const readSeqRef = useRef(0);
  const [loadState, setLoadState] = useState<QueueLoadState>('loading');
  const [notice, setNotice] = useState<string | null>(null);

  const progressMapRef = useRef<Map<string, ProgressData>>(new Map());
  const progressListenersRef = useRef<Set<() => void>>(new Set());

  const subscribeProgress = useCallback((callback: () => void) => {
    progressListenersRef.current.add(callback);
    return () => { progressListenersRef.current.delete(callback); };
  }, []);

  const getJobProgress = useCallback((jobId: string): ProgressData | null => progressMapRef.current.get(jobId) ?? null, []);

  const notifyProgressListeners = useCallback(() => {
    progressListenersRef.current.forEach((fn) => fn());
  }, []);

  /** Take main's list as the truth; seed progress for rows already rendering
   *  (a reloaded window shows where the render is, not 0%). */
  const applyJobs = useCallback((next: RenderQueueJob[]) => {
    const map = progressMapRef.current;
    for (const id of [...map.keys()]) {
      if (!next.some((j) => j.id === id && j.status === 'rendering')) map.delete(id);
    }
    for (const job of next) {
      if (job.status === 'rendering' && !map.has(job.id)) {
        map.set(job.id, { percent: job.progress, phase: 'rendering', framesRendered: job.framesRendered, totalFrames: job.totalFrames });
      }
    }
    setJobs(next);
    notifyProgressListeners();
  }, [notifyProgressListeners]);

  /** Read the pages shown again, one page per request (T17). A read that a
   *  newer one overtook is dropped. */
  const reload = useCallback(() => {
    const seq = ++readSeqRef.current;
    void (async () => {
      try {
        const res = await readQueuePages((req) => window.api.renderQueueList(req), pagesRef.current);
        if (seq !== readSeqRef.current) return;
        if (!res.ok) {
          // Main logged the cause; the screen says the list may be old (T115).
          log.warn('Render queue read refused; the shown list may be out of date');
          setLoadState('error');
          return;
        }
        applyJobs(res.jobs);
        setTotal(res.total);
        setPausedState(res.paused);
        setLoadState('ready');
      } catch (err) {
        log.error('Render queue read failed; the shown list may be out of date', err);
        if (seq === readSeqRef.current) setLoadState('error');
      }
    })();
  }, [applyJobs]);

  const loadMore = useCallback(() => {
    pagesRef.current += 1;
    reload();
  }, [reload]);

  useEffect(() => {
    reload();
    // The event carries no rows: read the shown pages again.
    const offChanged = window.api.onRenderQueueChanged(() => reload());
    const offProgress = window.api.onRenderProgress((event) => {
      // A tick without frame counts keeps the last ones.
      const prev = progressMapRef.current.get(event.jobId);
      progressMapRef.current.set(event.jobId, {
        percent: event.percent,
        phase: event.phase,
        framesRendered: event.framesRendered ?? prev?.framesRendered,
        totalFrames: event.totalFrames ?? prev?.totalFrames,
        message: event.message,
      });
      notifyProgressListeners();
    });
    const onFocus = () => reload();
    window.addEventListener('focus', onFocus);
    const timer = setInterval(reload, RESYNC_MS);
    return () => {
      offChanged();
      offProgress();
      window.removeEventListener('focus', onFocus);
      clearInterval(timer);
    };
  }, [reload, notifyProgressListeners]);

  const report = useCallback((res: { success: boolean; error?: string }) => {
    if (!res.success) setNotice(res.error ?? 'The render queue refused that request.');
  }, []);

  /** Hand a job to main. Throws a plain message when main refuses it, so the
   *  caller's own toast says why (every caller shows one). */
  const addJob = useCallback(async (options: AddJobOptions) => {
    let res: { success: boolean; error?: string };
    try {
      res = await window.api.renderQueueSubmit(options);
    } catch (err) {
      log.error('Render queue submit failed', err);
      throw new Error(toUserMessage(err, 'Could not add the render. Try again.'));
    }
    if (!res.success) throw new Error(res.error ?? 'The render queue refused that render.');
  }, []);

  /** Send one command to main; a refusal or a failed call shows a plain notice. */
  const command = useCallback(async (call: () => Promise<{ success: boolean; error?: string }>, failure: string) => {
    try {
      report(await call());
    } catch (err) {
      log.error(failure, err);
      setNotice(toUserMessage(err, failure));
    }
  }, [report]);

  const cancelJob = useCallback((id: string) =>
    command(() => window.api.renderQueueCancel({ id }), 'Could not cancel the render. Try again.'), [command]);
  const retryJob = useCallback((id: string) =>
    command(() => window.api.renderQueueRetry({ id }), 'Could not retry the render. Try again.'), [command]);
  const moveJob = useCallback((id: string, direction: 'up' | 'down') =>
    command(() => window.api.renderQueueMove({ id, direction }), 'Could not move the render. Try again.'), [command]);
  const setJobPriority = useCallback((id: string, priority: RenderJobPriority) =>
    command(() => window.api.renderQueueSetPriority({ id, priority }), 'Could not change the priority. Try again.'), [command]);
  const startJobNow = useCallback((id: string) =>
    command(() => window.api.renderQueueStartNow({ id }), 'Could not start the render now. Try again.'), [command]);
  const pauseJob = useCallback((id: string) =>
    command(() => window.api.renderQueuePauseJob({ id }), 'Could not pause the render. Try again.'), [command]);
  const resumeJob = useCallback((id: string) =>
    command(() => window.api.renderQueueResumeJob({ id }), 'Could not resume the render. Try again.'), [command]);
  const setPaused = useCallback((next: boolean) =>
    command(
      () => window.api.renderQueueSetPaused({ paused: next }),
      next ? 'Could not pause the queue. Try again.' : 'Could not resume the queue. Try again.',
    ), [command]);

  const clearCompleted = useCallback(() => {
    void (async () => {
      try {
        report(await window.api.renderQueueClearFinished());
      } catch (err) {
        log.error('Could not clear finished renders', err);
        setNotice(toUserMessage(err, 'Could not clear finished renders. Try again.'));
      }
    })();
  }, [report]);

  const openFile = useCallback(async (outputPath: string) => {
    await window.api.renderOpenFile({ filePath: outputPath });
  }, []);

  const openFolder = useCallback(async (outputPath: string) => {
    await window.api.renderOpenFolder({ filePath: outputPath });
  }, []);

  const dismissNotice = useCallback(() => setNotice(null), []);

  const value: RenderQueueContextValue = {
    jobs,
    total,
    paused,
    setPaused,
    loadMore,
    activeJob: jobs.find((j) => j.status === 'rendering') ?? null,
    activeCount: jobs.filter((j) => j.status === 'queued' || j.status === 'rendering').length,
    loadState,
    notice,
    dismissNotice,
    reload,
    addJob,
    cancelJob,
    retryJob,
    moveJob,
    setJobPriority,
    startJobNow,
    pauseJob,
    resumeJob,
    clearCompleted,
    openFile,
    openFolder,
    subscribeProgress,
    getJobProgress,
  };

  return <RenderQueueContext.Provider value={value}>{children}</RenderQueueContext.Provider>;
}

export function useRenderQueueContext(): RenderQueueContextValue {
  const context = useContext(RenderQueueContext);
  if (!context) {
    throw new Error('useRenderQueueContext must be used within a RenderQueueProvider');
  }
  return context;
}

/**
 * Subscribe to real-time progress for a specific job.
 * Uses useSyncExternalStore — only re-renders this component, not the whole tree.
 */
export function useJobProgress(jobId: string | undefined): ProgressData | null {
  const { subscribeProgress, getJobProgress } = useRenderQueueContext();
  return useSyncExternalStore(subscribeProgress, () => (jobId ? getJobProgress(jobId) : null));
}
