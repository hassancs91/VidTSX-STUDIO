import { useCallback, useEffect, useState } from 'react';
import type { OwnCommandAsk } from '@shared/ipc/types';
import { createRendererLogger } from '@renderer/utils/logger';
import { useRenderQueueContext } from '../contexts/RenderQueueContext';

const log = createRendererLogger('command-approval');

export type AsksLoadState = 'loading' | 'ready' | 'error';

/** The commands waiting for the user's yes (T37), read from main again
 *  whenever the queue changes, plus the ask a tray notification opened. */
export function useCommandAsks() {
  const { jobs } = useRenderQueueContext();
  const [asks, setAsks] = useState<OwnCommandAsk[]>([]);
  const [loadState, setLoadState] = useState<AsksLoadState>('loading');
  const [openedJobId, setOpenedJobId] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      const res = await window.api.ownCommandsAsks();
      if (res.success && res.asks) {
        setAsks(res.asks);
        setLoadState('ready');
      } else {
        setLoadState('error');
      }
    } catch (err) {
      log.error('Reading the commands waiting for approval failed', err);
      setLoadState('error');
    }
  }, []);

  // The queue's rows change on every ask, answer and timeout.
  useEffect(() => {
    void reload();
  }, [jobs, reload]);

  useEffect(
    () =>
      window.api.onOwnCommandsOpenAsk(({ jobId }) => {
        setOpenedJobId(jobId);
        void reload();
      }),
    [reload],
  );

  return { asks, loadState, reload, openedJobId };
}
