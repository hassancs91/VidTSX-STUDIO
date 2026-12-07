import { createContext, useContext, useState, useEffect, useCallback, useRef, useSyncExternalStore, type ReactNode } from 'react';
import type { RenderQueueJob, RenderPhase } from '@shared/ipc/types';
import type { AddJobOptions } from '../types';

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
  jobs: RenderQueueJob[];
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

  const reload = useCallback(() => {
    void (async () => {
      try {
        const res = await window.api.renderQueueList();
        if (res.error) {
          setLoadState('error');
          return;
        }
        applyJobs(res.jobs);
        setLoadState('ready');
      } catch {
        setLoadState('error');
      }
    })();
  }, [applyJobs]);

  useEffect(() => {
    reload();
    const offChanged = window.api.onRenderQueueChanged((event) => {
      applyJobs(event.jobs);
      setLoadState('ready');
    });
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
  }, [reload, applyJobs, notifyProgressListeners]);

  const report = useCallback((res: { success: boolean; error?: string }) => {
    if (!res.success) setNotice(res.error ?? 'The render queue refused that request.');
  }, []);

  /** Hand a job to main. Throws a plain message when main refuses it, so the
   *  caller's own toast says why (every caller shows one). */
  const addJob = useCallback(async (options: AddJobOptions) => {
    let res: { success: boolean; error?: string };
    try {
      res = await window.api.renderQueueSubmit(options);
    } catch {
      throw new Error('Could not add the render. See the log for details.');
    }
    if (!res.success) throw new Error(res.error ?? 'The render queue refused that render.');
  }, []);

  const cancelJob = useCallback(async (id: string) => {
    try {
      report(await window.api.renderQueueCancel({ id }));
    } catch {
      setNotice('Could not cancel the render. See the log for details.');
    }
  }, [report]);

  const retryJob = useCallback(async (id: string) => {
    try {
      report(await window.api.renderQueueRetry({ id }));
    } catch {
      setNotice('Could not retry the render. See the log for details.');
    }
  }, [report]);

  const clearCompleted = useCallback(() => {
    void (async () => {
      try {
        report(await window.api.renderQueueClearFinished());
      } catch {
        setNotice('Could not clear finished renders. See the log for details.');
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
    activeJob: jobs.find((j) => j.status === 'rendering') ?? null,
    activeCount: jobs.filter((j) => j.status === 'queued' || j.status === 'rendering').length,
    loadState,
    notice,
    dismissNotice,
    reload,
    addJob,
    cancelJob,
    retryJob,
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
