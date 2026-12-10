import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { DownloadProgressEvent, SdCliBuildIdIpc, SdImageCliStatusResponse } from '@shared/ipc/types';
import { describeEngineInstall, stepEngineInstall, type EngineInstallStatus } from '../services/engine-install';
import { engineRowState, type EngineRow } from '../services/engine-row';

const ENGINE_DOWNLOAD_TYPE = 'sdcli-binary';
const FINISHED = new Set(['completed', 'failed', 'cancelled']);
/** A second status read after the last download: main writes the engine's marker just after it. */
const SETTLE_RECHECK_MS = 2000;

function buildBytes(status: SdImageCliStatusResponse | null, build: string | undefined): number | undefined {
  return status?.builds?.find((b) => b.id === build)?.downloadBytes;
}

export interface SdCliRuntimeState {
  /** True until the first status read answers. */
  loading: boolean;
  installed: boolean;
  /** The engine status as main reports it (build, sizes, outdated); null until it was read. */
  status: SdImageCliStatusResponse | null;
  /** In-flight engine install (one bar across every download of the build), or null when idle. */
  install: EngineInstallStatus | null;
  /** What the row shows: state, wording, the size before the click, the build choice by hand. */
  row: EngineRow;
  /** The line under the install bar. */
  progressLabel?: string;
  error: string | null;
  /** One-click install of the pinned stable-diffusion.cpp release; `build` is a build chosen by hand. */
  installCli: (build?: SdCliBuildIdIpc) => Promise<void>;
  clearError: () => void;
}

/**
 * sd-cli (stable-diffusion.cpp) runtime state for the Image and Video status
 * strips: the engine status, plus the one-click install with its progress from
 * the global download broadcast (metadata.type 'sdcli-binary'; a build can be
 * two downloads in a row, metadata.part / parts). One hook for both pages — the
 * engine is shared, and an install started on one page keeps filling the bar
 * on the other.
 */
export function useSdCliRuntime(): SdCliRuntimeState {
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState<SdImageCliStatusResponse | null>(null);
  const [install, setInstall] = useState<EngineInstallStatus | null>(null);
  const [error, setError] = useState<string | null>(null);
  const installRef = useRef<EngineInstallStatus | null>(null);
  const statusRef = useRef<SdImageCliStatusResponse | null>(null);
  /** True while this window waits for its own install call. */
  const pendingRef = useRef(false);
  const mountedRef = useRef(true);

  const showInstall = useCallback((next: EngineInstallStatus | null) => {
    installRef.current = next;
    setInstall(next);
  }, []);

  const refreshStatus = useCallback(async () => {
    try {
      const next = await window.api.sdImageCliStatus();
      if (!mountedRef.current) return;
      statusRef.current = next;
      setStatus(next);
    } catch {
      // keep the last known status
    }
  }, []);

  useEffect(() => {
    mountedRef.current = true;
    let recheck: ReturnType<typeof setTimeout> | undefined;

    void (async () => {
      try {
        const [first, all] = await Promise.all([window.api.sdImageCliStatus(), window.api.downloadGetAll()]);
        if (!mountedRef.current) return;
        statusRef.current = first;
        setStatus(first);
        // An in-flight engine install survives a remount → restore its bar.
        const active = all.downloads.find(
          (d) => d.metadata?.type === ENGINE_DOWNLOAD_TYPE && !FINISHED.has(d.status),
        );
        if (active && !installRef.current) {
          const snapshot = {
            id: active.id,
            status: active.status,
            percent: active.percent,
            speedBps: active.speedBps,
            etaSeconds: active.etaSeconds,
            metadata: active.metadata,
          };
          showInstall(stepEngineInstall(null, snapshot, { buildBytes: buildBytes(first, active.metadata?.build) }).install);
        }
      } catch {
        // leave the defaults — the strip shows "Not installed"
      } finally {
        if (mountedRef.current) setLoading(false);
      }
    })();

    const unsubscribe = window.api.onDownloadProgress((event: DownloadProgressEvent) => {
      if (event.metadata?.type !== ENGINE_DOWNLOAD_TYPE) return;
      const step = stepEngineInstall(installRef.current, event, {
        buildBytes: buildBytes(statusRef.current, event.metadata.build),
        keepUntilResolved: pendingRef.current,
      });
      showInstall(step.install);
      if (step.error) setError(step.error);
      if (step.settled) {
        // Another window started this install: the status is the truth, not the event.
        void refreshStatus();
        clearTimeout(recheck);
        recheck = setTimeout(() => void refreshStatus(), SETTLE_RECHECK_MS);
      }
    });

    return () => {
      mountedRef.current = false;
      clearTimeout(recheck);
      unsubscribe();
    };
  }, [refreshStatus, showInstall]);

  const installCli = useCallback(
    async (build?: SdCliBuildIdIpc) => {
      if (pendingRef.current || installRef.current) return;
      pendingRef.current = true;
      showInstall({ progress: 0, speedBps: 0, etaSeconds: -1, status: 'queued', error: null });
      setError(null);
      try {
        const result = await window.api.sdImageCliInstall(build ? { build } : undefined);
        if (!result.success && mountedRef.current) setError(result.error || 'Engine install failed');
      } catch (err) {
        if (mountedRef.current) setError(err instanceof Error ? err.message : 'Engine install failed');
      } finally {
        // The call answers after every download, the extraction and the device
        // check, so this also covers a missed 'completed' broadcast.
        await refreshStatus();
        pendingRef.current = false;
        if (mountedRef.current) showInstall(null);
      }
    },
    [refreshStatus, showInstall],
  );

  const clearError = useCallback(() => setError(null), []);

  const installing = install !== null;
  const row = useMemo(() => engineRowState({ loading, installing, status }), [loading, installing, status]);
  const progressLabel = install ? describeEngineInstall(install) : undefined;

  return {
    loading,
    installed: status?.installed ?? false,
    status,
    install,
    row,
    progressLabel,
    error,
    installCli,
    clearError,
  };
}
