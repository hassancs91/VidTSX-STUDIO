import { describe, expect, it } from 'vitest';
import type { StudioPackItemRemoveResponse } from '@shared/ipc/types';
import {
  countPackItemUses,
  packItemRemoveConfirm,
  packItemRemoveOutcome,
  showsRemove,
  type PackUseTimeline,
} from './pack-item-remove';

const timeline: PackUseTimeline = {
  tracks: [
    {
      clips: [
        { transitionOut: { kind: 'vol/swirl' }, effects: [{ kind: 'looks/warm' }] },
        { transitionOut: { kind: 'core/push-left' } },
        { effects: [{ kind: 'looks/warm' }, { kind: 'looks/warm' }] },
        {},
      ],
    },
    {
      clips: [
        { transitionOut: { kind: 'vol/swirl' }, effects: [{ kind: 'looks/warm', disabled: true }] },
        { effects: [{ kind: 'looks/cold' }, { kind: 'looks/warm', disabled: true }] },
      ],
    },
  ],
};

const row = { kind: 'vol/swirl', name: 'Swirl', packName: 'Volume 01' };

describe('showsRemove', () => {
  it('shows a Remove only on a row main marked removable', () => {
    expect(showsRemove({ removable: true })).toBe(true);
    expect(showsRemove({})).toBe(false);
  });

  it('never derives it from the pack id', () => {
    const imported: { packId: string; removable?: true } = { packId: 'imported' };
    expect(showsRemove(imported)).toBe(false);
  });
});

describe('countPackItemUses', () => {
  it('counts the joins of the open project that use a transition', () => {
    expect(countPackItemUses('transition', 'vol/swirl', timeline)).toBe(2);
    expect(countPackItemUses('transition', 'core/push-left', timeline)).toBe(1);
    expect(countPackItemUses('transition', 'vol/other', timeline)).toBe(0);
  });

  it('counts the clips that carry a filter: once per clip, a switched-off one not at all', () => {
    expect(countPackItemUses('filter', 'looks/warm', timeline)).toBe(2);
    expect(countPackItemUses('filter', 'looks/cold', timeline)).toBe(1);
    expect(countPackItemUses('filter', 'looks/none', timeline)).toBe(0);
  });

  it('keeps the two kinds apart', () => {
    expect(countPackItemUses('filter', 'vol/swirl', timeline)).toBe(0);
    expect(countPackItemUses('transition', 'looks/warm', timeline)).toBe(0);
  });
});

describe('packItemRemoveConfirm', () => {
  it('a transition the open project does not use: a plain confirm', () => {
    expect(packItemRemoveConfirm('transition', 'Swirl', 0)).toEqual({
      title: 'Remove "Swirl"?',
      text: 'It is removed from this computer. Other projects that use it will show a crossfade until it is installed again.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Remove',
    });
  });

  it('a filter the open project does not use', () => {
    expect(packItemRemoveConfirm('filter', 'Warm', 0)).toEqual({
      title: 'Remove "Warm"?',
      text: 'It is removed from this computer. Other projects that use it will show the plain picture until it is installed again.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Remove',
    });
  });

  it('a transition used on several joins: warns and asks', () => {
    expect(packItemRemoveConfirm('transition', 'Swirl', 3)).toEqual({
      title: 'Remove "Swirl"?',
      text: 'This project uses it on 3 joins. They will play as a plain crossfade, in the preview and in exports, until it is installed again; the joins keep their setting. Other projects that use it will show a crossfade too.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Remove anyway',
    });
  });

  it('a transition used on one join', () => {
    const confirm = packItemRemoveConfirm('transition', 'Swirl', 1);
    expect(confirm.text).toBe(
      'This project uses it on 1 join. It will play as a plain crossfade, in the preview and in exports, until it is installed again; the join keeps its setting. Other projects that use it will show a crossfade too.',
    );
    expect(confirm.confirmLabel).toBe('Remove anyway');
  });

  it('a filter used on several clips, and on one', () => {
    expect(packItemRemoveConfirm('filter', 'Warm', 2).text).toBe(
      'This project uses it on 2 clips. They will show the plain picture, in the preview and in exports, until it is installed again; the clips keep their setting. Other projects that use it will show the plain picture too.',
    );
    expect(packItemRemoveConfirm('filter', 'Warm', 1).text).toBe(
      'This project uses it on 1 clip. It will show the plain picture, in the preview and in exports, until it is installed again; the clip keeps its setting. Other projects that use it will show the plain picture too.',
    );
    expect(packItemRemoveConfirm('filter', 'Warm', 2).confirmLabel).toBe('Remove anyway');
  });

  it('the open project is not known: claims nothing about it', () => {
    expect(packItemRemoveConfirm('transition', 'Swirl', null)).toEqual({
      title: 'Remove "Swirl"?',
      text: 'It is removed from this computer. Joins that use it, in this project or in others, will show a crossfade until it is installed again.',
      cancelLabel: 'Cancel',
      confirmLabel: 'Remove',
    });
    expect(packItemRemoveConfirm('filter', 'Warm', null).text).toBe(
      'It is removed from this computer. Clips that use it, in this project or in others, will show the plain picture until it is installed again.',
    );
  });
});

describe('packItemRemoveOutcome', () => {
  const removed = { type: 'transition' as const, kind: 'vol/swirl', packId: 'vol', itemId: 'swirl', packRemoved: false };

  it('a removal: the list re-scans and a quiet toast names the item', () => {
    expect(packItemRemoveOutcome('transition', row, { success: true, removed })).toEqual({
      changed: ['transition'],
      toast: { message: 'Removed "Swirl".', type: 'success' },
    });
  });

  it('the last item of a pack: the toast says the pack went too', () => {
    const res: StudioPackItemRemoveResponse = { success: true, removed: { ...removed, packRemoved: true } };
    expect(packItemRemoveOutcome('transition', row, res).toast).toEqual({
      message: 'Removed "Swirl". The pack "Volume 01" is now empty and was removed too.',
      type: 'success',
    });
  });

  it('the list that re-scans is the removed item\'s own', () => {
    const res: StudioPackItemRemoveResponse = { success: true, removed: { ...removed, type: 'filter' } };
    expect(packItemRemoveOutcome('filter', row, res).changed).toEqual(['filter']);
  });

  it('not-found (removed already, another window): no error, just a refresh', () => {
    expect(packItemRemoveOutcome('filter', row, { success: false, code: 'not-found', error: 'Not installed.' })).toEqual({
      changed: ['filter'],
      toast: null,
    });
  });

  it.each(['built-in', 'invalid-id', 'outside-packs-folder'] as const)('%s: an error toast with the answer\'s sentence, no refresh', (code) => {
    expect(packItemRemoveOutcome('transition', row, { success: false, code, error: 'The sentence from main.' })).toEqual({
      changed: [],
      toast: { message: 'The sentence from main.', type: 'error' },
    });
  });

  it('failed: the error, and a refresh (the file may be gone already)', () => {
    expect(packItemRemoveOutcome('transition', row, { success: false, code: 'failed', error: 'The file is in use.' })).toEqual({
      changed: ['transition'],
      toast: { message: 'The file is in use.', type: 'error' },
    });
  });

  it('an answer without a sentence, or no answer at all: a plain error', () => {
    const plain = { changed: [], toast: { message: 'Could not remove "Swirl".', type: 'error' } };
    expect(packItemRemoveOutcome('transition', row, { success: false, code: 'built-in' })).toEqual(plain);
    expect(packItemRemoveOutcome('transition', row, null)).toEqual(plain);
  });
});
