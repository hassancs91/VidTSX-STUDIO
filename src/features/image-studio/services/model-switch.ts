/** How long after the user's own provider change a re-picked model still counts as their doing. */
export const MODEL_SWITCH_ANNOUNCE_WINDOW_MS = 10_000;

export interface ModelSwitchInput {
  /** The ids the reloaded list holds. */
  modelIds: ReadonlyArray<string>;
  /** The model the panel had picked before the list reloaded ('' = none yet). */
  pickedId: string;
  /** When the user last changed the provider in this panel (ms); null = not since the last re-pick. */
  userSwitchedAt: number | null;
  /** The current time (ms). */
  now: number;
}

/**
 * X43: the panel re-picks the first model whenever its picked one is gone
 * from the list, and the list also reloads by itself (every visited screen
 * stays mounted, other screens change the providers, a provider can fall over
 * to another one). The toast "Model switched to ..." is only for a re-pick
 * the user caused: a provider change made in this panel a moment ago.
 */
export function shouldAnnounceModelSwitch({ modelIds, pickedId, userSwitchedAt, now }: ModelSwitchInput): boolean {
  if (modelIds.length === 0 || modelIds.includes(pickedId)) return false;
  if (userSwitchedAt === null) return false;
  const elapsed = now - userSwitchedAt;
  return elapsed >= 0 && elapsed <= MODEL_SWITCH_ANNOUNCE_WINDOW_MS;
}
