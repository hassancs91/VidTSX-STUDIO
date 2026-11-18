// B-inv-9: the handler of a single removal — it hands the service the two
// pack roots, passes its answer through (every refusal keeps its code), and
// turns a bad request or a thrown error into a typed answer, never a throw.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { IpcMainInvokeEvent } from 'electron';

const h = vi.hoisted(() => ({ remove: vi.fn() }));

vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({ info: () => undefined, warn: () => undefined, error: () => undefined, debug: () => undefined }),
  },
}));
vi.mock('../services/library/library-paths', () => ({ getInstalledPacksDir: () => 'C:/ud/packs' }));
vi.mock('../utils/paths', () => ({ getBuiltinPacksDir: () => 'C:/app/packs' }));
vi.mock('../services/studio/pack-item-remove', () => ({ removeInstalledPackItem: h.remove }));

import { handleStudioPackItemRemove } from './studio-pack-item-handlers';

const event = {} as IpcMainInvokeEvent;

beforeEach(() => {
  h.remove.mockReset();
});

describe('handleStudioPackItemRemove', () => {
  it('removes through the service on the two pack roots and answers what went', async () => {
    const removed = { type: 'transition', kind: 'demo/wipe', packId: 'demo', itemId: 'wipe', packRemoved: false };
    h.remove.mockResolvedValue({ ok: true, removed });

    expect(await handleStudioPackItemRemove(event, { type: 'transition', kind: 'demo/wipe' })).toEqual({ success: true, removed });
    expect(h.remove).toHaveBeenCalledWith(
      { type: 'transition', kind: 'demo/wipe' },
      { builtinRoot: 'C:/app/packs', installedRoot: 'C:/ud/packs' },
    );
  });

  it('passes a refusal through with its code', async () => {
    for (const code of ['built-in', 'not-found', 'outside-packs-folder', 'invalid-id'] as const) {
      h.remove.mockResolvedValue({ ok: false, code, error: `refused: ${code}` });
      expect(await handleStudioPackItemRemove(event, { type: 'filter', kind: 'core/noir' })).toEqual({
        success: false,
        code,
        error: `refused: ${code}`,
      });
    }
  });

  it('answers invalid-id for a malformed request without asking the service', async () => {
    const bad = [undefined, {}, { type: 'caption', kind: 'demo/wipe' }, { type: 'transition' }, { type: 'transition', kind: 7 }];
    for (const data of bad) {
      const answer = await handleStudioPackItemRemove(event, data as never);
      expect(answer).toMatchObject({ success: false, code: 'invalid-id' });
    }
    expect(h.remove).not.toHaveBeenCalled();
  });

  it('answers failed, never throws, when the disk says no', async () => {
    h.remove.mockRejectedValue(new Error('EPERM: operation not permitted'));
    expect(await handleStudioPackItemRemove(event, { type: 'transition', kind: 'demo/wipe' })).toEqual({
      success: false,
      code: 'failed',
      error: 'EPERM: operation not permitted',
    });
  });
});
