// Removing ONE installed transition or filter (B-inv-9). Main removes exactly
// what was asked and answers what went; whether the open project still uses
// the item is the renderer's question (it holds the timeline) — it asks the
// user BEFORE it calls this. Every refusal carries a code the panel can act on.

import type { IpcMainInvokeEvent } from 'electron';
import { logEngine } from '../../logging/log-engine';
import type { StudioPackItemRemoveRequest, StudioPackItemRemoveResponse } from '../../shared/ipc/types';
import { getInstalledPacksDir } from '../services/library/library-paths';
import { removeInstalledPackItem } from '../services/studio/pack-item-remove';
import { getBuiltinPacksDir } from '../utils/paths';

const log = logEngine.createLogger('PackItemRemove');

export async function handleStudioPackItemRemove(
  _event: IpcMainInvokeEvent,
  data: StudioPackItemRemoveRequest | undefined,
): Promise<StudioPackItemRemoveResponse> {
  try {
    if ((data?.type !== 'transition' && data?.type !== 'filter') || typeof data.kind !== 'string') {
      return { success: false, code: 'invalid-id', error: 'That is not the id of an installed transition or filter.' };
    }
    const outcome = await removeInstalledPackItem(
      { type: data.type, kind: data.kind },
      { builtinRoot: getBuiltinPacksDir(), installedRoot: getInstalledPacksDir() },
    );
    if (!outcome.ok) {
      log.warn('Pack item removal refused', { type: data.type, kind: data.kind, code: outcome.code });
      return { success: false, code: outcome.code, error: outcome.error };
    }
    log.info('Pack item removed', { ...outcome.removed });
    return { success: true, removed: outcome.removed };
  } catch (err) {
    log.error('Could not remove that pack item', err, { type: data?.type, kind: data?.kind });
    return { success: false, code: 'failed', error: err instanceof Error ? err.message : 'Could not remove that item.' };
  }
}
