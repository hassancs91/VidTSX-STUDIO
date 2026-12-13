import { useCallback, useEffect, useState } from 'react';
import { FolderOpen } from 'lucide-react';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

/**
 * Per-project cache footer: size readout + Open in Explorer + two-step Clear.
 * Lives on the browser card (never in the editor) so a clear can only happen
 * while the project is closed — reopening regenerates proxies/waveforms;
 * transcripts come back on an explicit re-run (verified 2026-08-13 sweep).
 */
export function ProjectCacheRow({ projectId }: { projectId: string }) {
  const [sizeBytes, setSizeBytes] = useState<number | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [clearing, setClearing] = useState(false);

  const refresh = useCallback(async () => {
    const res = await window.api.studioCacheInfo({ projectId });
    if (res.success && res.sizeBytes !== undefined) setSizeBytes(res.sizeBytes);
  }, [projectId]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const handleClear = async () => {
    setClearing(true);
    try {
      const res = await window.api.studioCacheClear({ projectId });
      if (res.success) await refresh();
    } finally {
      setClearing(false);
      setConfirming(false);
    }
  };

  return (
    <div
      data-cache-row={projectId}
      className="flex items-center gap-1.5 mt-1 text-[9px] text-text-dim"
      onClick={(e) => e.stopPropagation()}
    >
      <span data-cache-size={projectId} className="cursor-default">
        Cache {sizeBytes === null ? '…' : formatBytes(sizeBytes)}
      </span>
      <span className="flex-1" />
      {confirming ? (
        <>
          <button
            data-cache-clear-confirm={projectId}
            onClick={() => void handleClear()}
            disabled={clearing}
            title="Preview copies are made again when the project opens. Transcripts have to be run again."
            className="text-accent-red hover:underline disabled:opacity-50"
          >
            {clearing ? 'Clearing…' : 'Really clear?'}
          </button>
          <button
            onClick={() => setConfirming(false)}
            disabled={clearing}
            className="text-text-muted hover:underline disabled:opacity-50"
          >
            Cancel
          </button>
        </>
      ) : (
        <>
          <button
            data-cache-open={projectId}
            onClick={() => void window.api.studioCacheOpen({ projectId })}
            title="Open the cache folder"
            className="flex items-center gap-0.5 text-text-secondary hover:text-text-primary opacity-0 group-hover:opacity-100 transition-opacity"
          >
            <FolderOpen size={10} strokeWidth={1.5} />
            Open
          </button>
          <button
            data-cache-clear={projectId}
            onClick={() => setConfirming(true)}
            title="Delete the cache. Transcripts have to be run again."
            className="text-text-secondary hover:text-accent-red opacity-0 group-hover:opacity-100 transition-opacity"
          >
            Clear
          </button>
        </>
      )}
    </div>
  );
}
