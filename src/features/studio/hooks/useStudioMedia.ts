import { previewSourceOf } from '../services/preview-source';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { StudioMediaJobEvent } from '@shared/ipc/types';
import { findSttEntry } from '@shared/presets/stt-models';
import { toUserMessage } from '@shared/errors';
import type { StudioAssetTranscript, StudioMediaAsset, StudioProject } from '../types';
import type { ClipWaveformData } from '../components/timeline/TimelineClip';
import { markOpen } from '../services/open-timing';
import { decodeBase64Utf8 } from '../services/cache-text';
import { patchProjectAsset, sameIdSet, withCacheFile } from '../services/asset-patch';

interface WaveformFile {
  peaksPerSecond: number;
  peaks: number[];
}

export interface TranscribeProgress {
  percent: number;
  message?: string;
}

/** Outcome of a Locate… attempt, for the shell to route (toast / confirm). */
export type RelinkResult =
  | { status: 'ok' }
  | { status: 'canceled' }
  | { status: 'mismatch'; pickedPath: string }
  | { status: 'error'; message: string };

/**
 * Derived-media side of the editor: asks the main process for 720p proxies and
 * waveforms, folds job results back into the document, and resolves the URLs
 * the preview plays through. Also owns the per-asset transcription actions —
 * those jobs share the same event stream but only ever start from an explicit
 * user click, never from import.
 *
 * Preview always prefers a ready proxy and falls back to the original, so the
 * editor is usable the moment media is imported and simply gets lighter once
 * the background jobs land.
 */
export function useStudioMedia(
  projectId: string,
  folderPath: string | null,
  assets: StudioMediaAsset[],
  updateProject: (updater: (prev: StudioProject) => StudioProject) => void,
) {
  const [assetBaseUrl, setAssetBaseUrl] = useState<string | null>(null);
  // Environmental state, deliberately NOT in the document: whether the source
  // file is reachable on THIS machine right now (Slice F relink).
  const [missingAssetIds, setMissingAssetIds] = useState<ReadonlySet<string>>(new Set());
  const [waveforms, setWaveforms] = useState<Map<string, ClipWaveformData>>(new Map());
  const [transcribeProgress, setTranscribeProgress] = useState<Map<string, TranscribeProgress>>(
    new Map(),
  );
  // Proxy transcode percent, transient like transcript progress — the document
  // only ever sees the generating/ready/error status changes.
  const [proxyPercents, setProxyPercents] = useState<Map<string, number>>(new Map());
  const loadingWaveforms = useRef(new Set<string>());

  const patchAsset = useCallback(
    (assetId: string, patch: (asset: StudioMediaAsset) => StudioMediaAsset) => {
      // Identity-preserving: a no-op patch leaves the document untouched.
      updateProject((prev) => patchProjectAsset(prev, assetId, patch));
    },
    [updateProject],
  );

  const clearProgress = useCallback((assetId: string) => {
    setTranscribeProgress((prev) => {
      if (!prev.has(assetId)) return prev;
      const next = new Map(prev);
      next.delete(assetId);
      return next;
    });
  }, []);

  const applyEvent = useCallback(
    (event: StudioMediaJobEvent) => {
      if (event.projectId !== projectId) return;
      // Analysis tracks are environmental, not document state — the analysis
      // hook (useAnalysisTracks) folds them; nothing here must mistake one
      // for a waveform.
      if (event.kind === 'faceTrack' || event.kind === 'subjectMask') return;

      if (event.kind === 'transcript') {
        if (event.status === 'generating') {
          // Progress ticks live in transient state only — writing them into
          // the document would spam the debounced autosave.
          setTranscribeProgress((prev) =>
            new Map(prev).set(event.assetId, {
              percent: event.percent ?? 0,
              message: event.message,
            }),
          );
          return;
        }
        clearProgress(event.assetId);
        patchAsset(event.assetId, (asset) => {
          if (event.status === 'canceled') {
            const { transcript: _removed, ...rest } = asset;
            return rest;
          }
          if (event.status === 'ready') {
            return {
              ...asset,
              transcript: {
                path: event.relPath ?? asset.transcript?.path ?? '',
                status: 'ready',
                engine: event.transcript?.engine ?? asset.transcript?.engine ?? 'whisper',
                sttModelId: event.transcript?.sttModelId ?? asset.transcript?.sttModelId,
                language: event.transcript?.language,
                hasWords: event.transcript?.hasWords ?? false,
                wordCount: event.transcript?.wordCount,
                features: event.transcript?.features,
              },
            };
          }
          if (!asset.transcript) return asset;
          return { ...asset, transcript: { ...asset.transcript, status: 'error' } };
        });
        return;
      }

      if (event.kind === 'proxy') {
        setProxyPercents((prev) => {
          if (event.status === 'generating') {
            if (event.percent === undefined && !prev.has(event.assetId)) return prev;
            return new Map(prev).set(event.assetId, event.percent ?? 0);
          }
          if (!prev.has(event.assetId)) return prev;
          const next = new Map(prev);
          next.delete(event.assetId);
          return next;
        });
        // Percent ticks stop here — the document already holds status
        // 'generating' from the job's first (percent-less) event, and writing
        // each tick would spam the debounced autosave.
        if (event.status === 'generating' && event.percent !== undefined) return;
      }

      // Opening a project re-announces every cache file already on disk —
      // those must not touch the document (see services/asset-patch.ts).
      const kind = event.kind === 'proxy' ? 'proxy' : 'waveform';
      patchAsset(event.assetId, (asset) =>
        withCacheFile(asset, kind, {
          path: event.relPath ?? asset[kind]?.path ?? '',
          status: event.status === 'ready' ? 'ready' : event.status === 'error' ? 'error' : 'generating',
        }),
      );
    },
    [projectId, patchAsset, clearProgress],
  );

  // Request caches whenever the set of assets changes (already-generated files
  // come back as immediate 'ready' results, so this is cheap to re-run). The
  // key includes each asset's PATH so a relink re-runs detection and jobs.
  const assetKey = assets.map((a) => `${a.id}:${a.path}`).join(',');
  useEffect(() => {
    if (!projectId || assets.length === 0) return;
    let cancelled = false;
    markOpen('media-prepare:start');
    void window.api
      .studioMediaPrepare({
        projectId,
        assets: assets.map((a) => ({
          id: a.id,
          kind: a.kind,
          path: a.path,
          hasAudio: a.probe.hasAudio,
          hash: a.hash,
        })),
      })
      .then((res) => {
        markOpen('media-prepare:end');
        if (cancelled || !res.success) return;
        if (res.assetBaseUrl) setAssetBaseUrl(res.assetBaseUrl);
        const missing = res.missing ?? [];
        setMissingAssetIds((prev) => (sameIdSet(prev, missing) ? prev : new Set(missing)));
        // Silent library heal (L7): main found the moved file by content
        // hash — merge the new path. The prepare effect re-runs off the
        // path change and comes back clean; caches are keyed by asset id.
        for (const heal of res.healed ?? []) {
          patchAsset(heal.assetId, (asset) => ({ ...asset, path: heal.path }));
        }
        for (const event of res.ready ?? []) applyEvent(event);
      });
    return () => {
      cancelled = true;
    };
    // applyEvent is intentionally out of the deps — it changes identity with
    // every document write, which would re-request on every edit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, assetKey]);

  useEffect(() => {
    return window.api.onStudioMediaJobEvent(applyEvent);
  }, [applyEvent]);

  // Pull peak data for every waveform that has landed. The reads that start
  // together (a project open starts them all) land in ONE state update — one
  // editor render instead of one per asset.
  useEffect(() => {
    const pending = assets.flatMap((asset) => {
      const relPath = asset.waveform?.status === 'ready' ? asset.waveform.path : null;
      if (!relPath || waveforms.has(asset.id) || loadingWaveforms.current.has(asset.id)) return [];
      loadingWaveforms.current.add(asset.id);
      return [{ assetId: asset.id, relPath }];
    });
    if (pending.length === 0) return;
    void (async () => {
      const loaded = await Promise.all(
        pending.map(async ({ assetId, relPath }): Promise<[string, ClipWaveformData] | null> => {
          try {
            const res = await window.api.studioCacheRead({ projectId, relPath });
            markOpen(`waveform:read:${assetId}`);
            if (!res.success || !res.data) return null;
            const parsed = JSON.parse(decodeBase64Utf8(res.data)) as WaveformFile;
            if (!Array.isArray(parsed.peaks) || !parsed.peaksPerSecond) return null;
            return [assetId, { peaks: parsed.peaks, peaksPerSecond: parsed.peaksPerSecond }];
          } catch {
            return null; // A missing waveform just means no wave drawn on the clip.
          }
        }),
      );
      const found = loaded.filter((entry): entry is [string, ClipWaveformData] => entry !== null);
      if (found.length > 0) setWaveforms((prev) => new Map([...prev, ...found]));
      for (const { assetId } of pending) loadingWaveforms.current.delete(assetId);
    })();
  }, [assets, projectId, waveforms]);

  /** Start (or restart) transcription for one asset. Explicit action only. */
  const transcribe = useCallback(
    async (asset: StudioMediaAsset, sttModelId: string): Promise<string | null> => {
      const res = await window.api.studioTranscribeStart({
        projectId,
        assetId: asset.id,
        sourcePath: asset.path,
        sttModelId,
      });
      if (!res.success) return res.error ?? 'Failed to start transcription';
      const entry = findSttEntry(sttModelId);
      const transcript: StudioAssetTranscript = {
        path: `transcripts/${asset.id}.json`,
        status: 'generating',
        engine:
          entry?.provider === 'assemblyai'
            ? 'assemblyai'
            : entry?.provider === 'elevenlabs'
              ? 'elevenlabs'
              : 'whisper',
        sttModelId,
        hasWords: false,
      };
      patchAsset(asset.id, (prev) => ({ ...prev, transcript }));
      setTranscribeProgress((prev) => new Map(prev).set(asset.id, { percent: 0 }));
      return null;
    },
    [projectId, patchAsset],
  );

  const cancelTranscribe = useCallback(
    async (assetId: string) => {
      const res = await window.api.studioTranscribeCancel({ projectId, assetId });
      if (!res.success) {
        // No live job (e.g. a stale 'generating' left by a closed session) —
        // clean the document up locally since no 'canceled' event will come.
        clearProgress(assetId);
        patchAsset(assetId, (asset) => {
          const { transcript: _removed, ...rest } = asset;
          return rest;
        });
      }
    },
    [projectId, patchAsset, clearProgress],
  );

  const getTranscribeProgress = useCallback(
    (assetId: string): TranscribeProgress | null => transcribeProgress.get(assetId) ?? null,
    [transcribeProgress],
  );

  /** Proxy transcode percent while the asset's proxy is generating, else null. */
  const getProxyPercent = useCallback(
    (assetId: string): number | null => proxyPercents.get(assetId) ?? null,
    [proxyPercents],
  );

  /**
   * Clear an asset's transcript from the document — back to untranscribed.
   * The cache JSON stays on disk (prepare never reads transcripts back into
   * the document; the next transcription run overwrites it).
   */
  const resetTranscript = useCallback(
    (assetId: string) => {
      clearProgress(assetId);
      patchAsset(assetId, (asset) => {
        const { transcript: _removed, ...rest } = asset;
        return rest;
      });
    },
    [patchAsset, clearProgress],
  );

  /**
   * Locate… a missing source file. Without `filePath` main opens the native
   * dialog; the mismatch-confirm retry passes the picked path back with
   * `allowMismatch`. On success the new path/probe/hash merge into the asset —
   * the prepare effect re-runs off the path change, so derived caches (keyed
   * by asset id) come back 'ready' immediately and only regenerate if absent.
   */
  const relink = useCallback(
    async (
      asset: StudioMediaAsset,
      filePath?: string,
      allowMismatch = false,
    ): Promise<RelinkResult> => {
      try {
        const res = await window.api.studioMediaRelink({
          projectId,
          assetId: asset.id,
          expectedHash: asset.hash,
          ...(filePath ? { filePath } : {}),
          ...(allowMismatch ? { allowMismatch } : {}),
        });
        if (!res.success) {
          if (res.mismatch && res.pickedPath) {
            return { status: 'mismatch', pickedPath: res.pickedPath };
          }
          return { status: 'error', message: res.error ?? 'Could not reconnect that file.' };
        }
        if (res.canceled) return { status: 'canceled' };
        const relinked = res.asset;
        if (!relinked) return { status: 'error', message: 'No file was returned.' };
        patchAsset(asset.id, (prev) => {
          const next = { ...prev, path: relinked.path, probe: relinked.probe };
          // A stale hash would poison the NEXT relink check — replace or drop.
          if (relinked.hash) next.hash = relinked.hash;
          else delete next.hash;
          return next;
        });
        setMissingAssetIds((prev) => {
          if (!prev.has(asset.id)) return prev;
          const next = new Set(prev);
          next.delete(asset.id);
          return next;
        });
        return { status: 'ok' };
      } catch (err) {
        return { status: 'error', message: toUserMessage(err, 'Could not reconnect that file.') };
      }
    },
    [projectId, patchAsset],
  );

  const cacheUrl = useCallback(
    (relPath: string): string | null => {
      if (!assetBaseUrl || !folderPath) return null;
      const absolute = `${folderPath}/cache/${relPath}`;
      return `${assetBaseUrl}/asset?path=${encodeURIComponent(absolute)}`;
    },
    [assetBaseUrl, folderPath],
  );

  const resolvePreviewUrl = useCallback(
    (assetId: string): string | null => {
      const asset = assets.find((a) => a.id === assetId);
      if (!asset || !assetBaseUrl) return null;
      // X128: a transparent WebM plays from its original (its proxy has no alpha).
      if (asset.proxy && previewSourceOf(asset) === 'proxy') {
        const proxyUrl = cacheUrl(asset.proxy.path);
        if (proxyUrl) return proxyUrl;
      }
      return `${assetBaseUrl}/asset?path=${encodeURIComponent(asset.path)}`;
    },
    [assets, assetBaseUrl, cacheUrl],
  );

  const getWaveform = useCallback(
    (assetId: string): ClipWaveformData | null => waveforms.get(assetId) ?? null,
    [waveforms],
  );

  const proxyProgress = useMemo(() => {
    const videos = assets.filter((a) => a.kind === 'video');
    const ready = videos.filter((a) => a.proxy?.status === 'ready').length;
    return { total: videos.length, ready };
  }, [assets]);

  return {
    assetBaseUrl,
    resolvePreviewUrl,
    getWaveform,
    proxyProgress,
    transcribe,
    cancelTranscribe,
    resetTranscript,
    getTranscribeProgress,
    getProxyPercent,
    missingAssetIds,
    relink,
  };
}
