import { useCallback, useEffect, useRef, useState } from 'react';
import type { StudioFeedbackResponse } from '@shared/ipc/types';
import type {
  StudioFeedbackFormat,
  StudioFeedbackItem,
  StudioFeedbackItemPatch,
  StudioFeedbackSyncChange,
} from '@shared/types/studio-feedback';

export type FeedbackLoadStatus = 'loading' | 'ready' | 'error';

/**
 * The project's feedback as it is on disk (`feedback/feedback.json`). The file
 * is the truth: every answer from main carries the whole list, and the list is
 * read again when the window gets focus, so a reply written from outside shows.
 */
export function useProjectFeedback(projectId: string, format: StudioFeedbackFormat) {
  const [items, setItems] = useState<StudioFeedbackItem[]>([]);
  const [status, setStatus] = useState<FeedbackLoadStatus>('loading');
  /** Why the list could not be read (status 'error'). */
  const [loadError, setLoadError] = useState<string | null>(null);
  /** Why the last change was refused; cleared by the next change that lands. */
  const [actionError, setActionError] = useState<string | null>(null);
  const { fps, width, height } = format;
  const request = useRef({ projectId, format: { fps, width, height } });
  request.current = { projectId, format: { fps, width, height } };

  const reload = useCallback(async () => {
    const asked = request.current.projectId;
    let res: StudioFeedbackResponse;
    try {
      res = await window.api.studioFeedbackLoad(request.current);
    } catch {
      res = { success: false, error: 'The feedback could not be read.' };
    }
    if (request.current.projectId !== asked) return;
    if (res.success && res.doc) {
      setItems(res.doc.items);
      setStatus('ready');
      setLoadError(null);
    } else {
      setStatus('error');
      setLoadError(res.error ?? 'The feedback could not be read.');
    }
  }, []);

  useEffect(() => {
    setStatus('loading');
    setItems([]);
    void reload();
    const onFocus = () => void reload();
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [projectId, fps, width, height, reload]);

  /** Apply an answer from main; false (and a message for the user) when it refused. */
  const land = useCallback((res: StudioFeedbackResponse, fallback: string): boolean => {
    if (res.success && res.doc) {
      setItems(res.doc.items);
      setStatus('ready');
      setActionError(null);
      return true;
    }
    setActionError(res.error ?? fallback);
    return false;
  }, []);

  /** Create (no id) or change an item; resolves with its id, or null when refused. */
  const save = useCallback(
    async (item: StudioFeedbackItemPatch): Promise<number | null> => {
      try {
        const res = await window.api.studioFeedbackSave({ ...request.current, item });
        return land(res, 'The feedback could not be saved.') ? (res.id ?? null) : null;
      } catch {
        setActionError('The feedback could not be saved.');
        return null;
      }
    },
    [land],
  );

  const remove = useCallback(
    async (id: number): Promise<boolean> => {
      try {
        return land(await window.api.studioFeedbackDelete({ ...request.current, id }), 'The feedback item could not be deleted.');
      } catch {
        setActionError('The feedback item could not be deleted.');
        return false;
      }
    },
    [land],
  );

  /** Keep a picture of that part of the window as the item's PNG. */
  const capture = useCallback(
    async (id: number, rect: { x: number; y: number; width: number; height: number }): Promise<boolean> => {
      try {
        return land(
          await window.api.studioFeedbackCapture({ ...request.current, id, rect }),
          'The picture of the drawing could not be saved.',
        );
      } catch {
        setActionError('The picture of the drawing could not be saved.');
        return false;
      }
    },
    [land],
  );

  /** Move items with the edit and settle the ones that waited for a review card. */
  const sync = useCallback(
    async (changes: StudioFeedbackSyncChange[]): Promise<boolean> => {
      try {
        return land(await window.api.studioFeedbackSync({ ...request.current, changes }), 'The feedback could not be moved with the edit.');
      } catch {
        setActionError('The feedback could not be moved with the edit.');
        return false;
      }
    },
    [land],
  );

  return { items, status, loadError, actionError, reload, save, remove, capture, sync, fail: setActionError };
}

export type ProjectFeedback = ReturnType<typeof useProjectFeedback>;
