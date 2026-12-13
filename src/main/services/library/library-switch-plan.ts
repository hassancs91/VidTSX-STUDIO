// The saved plan to move to another library folder, so a switch survives a
// restart or a crash, and what came of it.

import { getValue, setValue } from '../settings-db';
import type { LibrarySwitchMode, LibrarySwitchOutcome, LibrarySwitchStatus } from '../../../shared/types/library-folder';

export interface LibrarySwitchPlan {
  /** Also written inside the copy, so the folder can be told from any other. */
  id: string;
  mode: LibrarySwitchMode;
  from: string;
  to: string;
  /** What the setting becomes: null = the default folder. */
  override: string | null;
  status: LibrarySwitchStatus;
  error?: string;
}

/** Where the plan and its outcome are kept; faked in tests. */
export interface SwitchStore {
  getPlan(): LibrarySwitchPlan | null;
  setPlan(plan: LibrarySwitchPlan | null): void;
  getOutcome(): LibrarySwitchOutcome | null;
  setOutcome(outcome: LibrarySwitchOutcome | null): void;
}

const PLAN_KEY = 'librarySwitchPlan';
const OUTCOME_KEY = 'librarySwitchOutcome';

function isPlan(value: unknown): value is LibrarySwitchPlan {
  const p = value as Partial<LibrarySwitchPlan> | null | undefined;
  return typeof p === 'object' && p !== null && typeof p.id === 'string' && typeof p.from === 'string'
    && typeof p.to === 'string' && (p.override === null || typeof p.override === 'string')
    && (p.mode === 'copy' || p.mode === 'use')
    && (p.status === 'copying' || p.status === 'stopped' || p.status === 'ready');
}

export const settingsSwitchStore: SwitchStore = {
  getPlan() {
    const plan = getValue<unknown>(PLAN_KEY);
    return isPlan(plan) ? plan : null;
  },
  setPlan: (plan) => setValue(PLAN_KEY, plan ?? undefined),
  getOutcome: () => getValue<LibrarySwitchOutcome>(OUTCOME_KEY) ?? null,
  setOutcome: (outcome) => setValue(OUTCOME_KEY, outcome ?? undefined),
};
