// Import-a-TSX state for the pool's Shots section (TSX_SHOTS_DESIGN.md §D14).
//
// Deliberately thin: every source funnels into the SAME ipc call, which funnels
// into the same main-process accept path. Picking a Creator project supplies a
// file path and a name; the file picker supplies neither (main opens the OS
// dialog); "Convert for Studio" re-sends the source main echoed back, with
// conform: true. A ready shot arrives on the shot job stream like any other —
// nothing here touches the registry.

import { useCallback, useState } from 'react';
import type { StudioCreatorProject, StudioShotImportReport } from '@shared/ipc/types';
import { rawErrorMessage, toUserMessage } from '@shared/errors';

/** A failed import, with the source kept so Convert can retry it. */
export interface ShotImportFailure {
  message: string;
  details?: string;
  /** Only the allowlist gap failed — one conform pass would fix it. */
  conformable: boolean;
  sourcePath?: string;
  name?: string;
}

interface Options {
  projectId: string;
  providerId?: string;
  model?: string;
}

export function useShotImport({ projectId, providerId, model }: Options) {
  const [creatorProjects, setCreatorProjects] = useState<StudioCreatorProject[] | null>(null);
  const [listing, setListing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<ShotImportFailure | null>(null);
  // What the bundle step did on the last successful import (gap 2), for the panel.
  const [lastReport, setLastReport] = useState<StudioShotImportReport | null>(null);

  /** Scanned on demand — the picker asks each time it opens (folder-as-truth). */
  const loadCreatorProjects = useCallback(async () => {
    setListing(true);
    try {
      const res = await window.api.studioCreatorProjects();
      setCreatorProjects(res.success && res.projects ? res.projects : []);
      if (!res.success) {
        setFailure({ message: res.error ?? 'Could not list your Motion projects.', conformable: false });
      }
    } catch (err) {
      setCreatorProjects([]);
      setFailure({
        message: toUserMessage(err, 'Could not list your Motion projects.'),
        details: rawErrorMessage(err) || undefined,
        conformable: false,
      });
    } finally {
      setListing(false);
    }
  }, []);

  const runImport = useCallback(
    async (source: { sourcePath?: string; name?: string; conform?: boolean }) => {
      setBusy(true);
      setFailure(null);
      setLastReport(null);
      try {
        const res = await window.api.studioShotImport({
          projectId,
          ...(source.sourcePath ? { sourcePath: source.sourcePath } : {}),
          ...(source.name ? { name: source.name } : {}),
          ...(source.conform ? { conform: true } : {}),
          ...(providerId ? { providerId } : {}),
          ...(model ? { model } : {}),
        });
        if (res.success || res.canceled) {
          if (res.success && res.report) setLastReport(res.report);
          return res.success;
        }
        setFailure({
          message: res.error ?? 'Could not import that file.',
          conformable: res.conformable === true,
          ...(res.sourcePath ? { sourcePath: res.sourcePath } : {}),
          ...(res.name ? { name: res.name } : {}),
        });
        return false;
      } catch (err) {
        setFailure({
          message: toUserMessage(err, 'Could not import that file.'),
          details: rawErrorMessage(err) || undefined,
          conformable: false,
        });
        return false;
      } finally {
        setBusy(false);
      }
    },
    [projectId, providerId, model],
  );

  const importFromCreator = useCallback(
    (project: StudioCreatorProject) => runImport({ sourcePath: project.filePath, name: project.name }),
    [runImport],
  );

  /** No path: main opens the OS picker (the renderer never sees file paths first). */
  const importFromFile = useCallback(() => runImport({}), [runImport]);

  const convertForStudio = useCallback(() => {
    if (!failure?.conformable || !failure.sourcePath) return Promise.resolve(false);
    return runImport({
      sourcePath: failure.sourcePath,
      ...(failure.name ? { name: failure.name } : {}),
      conform: true,
    });
  }, [failure, runImport]);

  return {
    creatorProjects,
    listing,
    busy,
    failure,
    lastReport,
    clearFailure: useCallback(() => setFailure(null), []),
    /** Surface a failure raised outside the hook (Q1c reconcile) through the
     *  same banner — Convert works because sourcePath rides along. */
    reportFailure: useCallback((f: ShotImportFailure) => setFailure(f), []),
    loadCreatorProjects,
    importFromCreator,
    importFromFile,
    convertForStudio,
  };
}
