// Removing ONE installed transition or filter from its panel (B-inv-9): the
// rules, pure. Which rows show a Remove, how many places of the open project
// use the item, what the confirm says, and what each answer of
// `studioPackItemRemove` shows. Main never refuses an item that is in use: a
// missing transition plays as a crossfade and a missing filter as the plain
// picture, so the renderer warns and asks.

import type { StudioPackItemRemoveResponse } from '@shared/ipc/types';
import type { PackItemType } from '@shared/studio/pack-package';

/** The slice of the open timeline the counts read. */
export interface PackUseTimeline {
  tracks: readonly {
    clips: readonly {
      transitionOut?: { kind: string } | null | undefined;
      effects?: readonly { kind: string; disabled?: boolean | undefined }[] | undefined;
    }[];
  }[];
}

/** What the confirm and the toasts name. */
export interface PackItemRemoveRow {
  kind: string;
  name: string;
  packName: string;
}

export interface PackItemRemoveConfirm {
  title: string;
  text: string;
  cancelLabel: string;
  confirmLabel: string;
}

export interface PackItemRemoveOutcome {
  /** The lists to re-scan (`announcePacksChanged`); empty = none. */
  changed: PackItemType[];
  toast: { message: string; type: 'success' | 'error' } | null;
}

/** Only main knows built-in from installed: it marks the rows, the pack id says nothing. */
export function showsRemove(row: { removable?: boolean | undefined }): boolean {
  return row.removable === true;
}

/**
 * The places of the open project that use the item: the joins whose
 * transition it is, or the clips that carry the filter — once per clip, a
 * switched-off one not at all (as `referencedFilterKinds` reads them).
 */
export function countPackItemUses(type: PackItemType, kind: string, timeline: PackUseTimeline): number {
  let uses = 0;
  for (const track of timeline.tracks) {
    for (const clip of track.clips) {
      const used =
        type === 'transition'
          ? clip.transitionOut?.kind === kind
          : (clip.effects ?? []).some((effect) => !effect.disabled && effect.kind === kind);
      if (used) uses += 1;
    }
  }
  return uses;
}

const WORDS: Record<PackItemType, { place: [string, string]; fallback: string; plays: string }> = {
  transition: { place: ['join', 'joins'], fallback: 'a crossfade', plays: 'play as a plain crossfade' },
  filter: { place: ['clip', 'clips'], fallback: 'the plain picture', plays: 'show the plain picture' },
};

const capital = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);

/** `uses`: the count in the open project; null = the open project is not known. */
export function packItemRemoveConfirm(type: PackItemType, name: string, uses: number | null): PackItemRemoveConfirm {
  const { place, fallback, plays } = WORDS[type];
  const base = { title: `Remove "${name}"?`, cancelLabel: 'Cancel' };
  if (uses === null) {
    return {
      ...base,
      text: `It is removed from this computer. ${capital(place[1])} that use it, in this project or in others, will show ${fallback} until it is installed again.`,
      confirmLabel: 'Remove',
    };
  }
  if (uses <= 0) {
    return {
      ...base,
      text: `It is removed from this computer. Other projects that use it will show ${fallback} until it is installed again.`,
      confirmLabel: 'Remove',
    };
  }
  const one = uses === 1;
  const keep = one ? `the ${place[0]} keeps its setting` : `the ${place[1]} keep their setting`;
  return {
    ...base,
    text:
      `This project uses it on ${uses} ${place[one ? 0 : 1]}. ${one ? 'It' : 'They'} will ${plays}, in the preview and in exports, ` +
      `until it is installed again; ${keep}. Other projects that use it will show ${fallback} too.`,
    confirmLabel: 'Remove anyway',
  };
}

/** `res`: the channel's answer; null = the call itself failed. */
export function packItemRemoveOutcome(
  type: PackItemType,
  row: PackItemRemoveRow,
  res: StudioPackItemRemoveResponse | null,
): PackItemRemoveOutcome {
  if (res?.success) {
    const gone = res.removed?.packRemoved ? ` The pack "${row.packName}" is now empty and was removed too.` : '';
    return { changed: [res.removed?.type ?? type], toast: { message: `Removed "${row.name}".${gone}`, type: 'success' } };
  }
  // Removed already (another window): the list is stale, nothing went wrong.
  if (res?.code === 'not-found') return { changed: [type], toast: null };
  return {
    // A removal that failed half-way may have taken the file: show what is there.
    changed: res?.code === 'failed' ? [type] : [],
    toast: { message: res?.error || `Could not remove "${row.name}".`, type: 'error' },
  };
}
