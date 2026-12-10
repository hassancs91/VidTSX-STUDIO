// The renders running now, each in its lane (T15), so the scheduler can ask
// "is there room in this lane?" without counting by hand.

import type { JobLane } from './job-lane';

export interface RunSlotState {
  lane: JobLane;
  cancelled: boolean;
  done: Promise<void>;
  /** A heavy render's core share, fixed at its start (T108). */
  coreShare?: number;
}

export class RunningSlots {
  private readonly slots = new Map<string, RunSlotState>();

  get size(): number {
    return this.slots.size;
  }

  count(lane: JobLane): number {
    let n = 0;
    for (const slot of this.slots.values()) if (slot.lane === lane) n++;
    return n;
  }

  has(id: string): boolean {
    return this.slots.has(id);
  }

  get(id: string): RunSlotState | undefined {
    return this.slots.get(id);
  }

  set(id: string, slot: RunSlotState): void {
    this.slots.set(id, slot);
  }

  delete(id: string): void {
    this.slots.delete(id);
  }

  ids(): string[] {
    return [...this.slots.keys()];
  }

  values(): RunSlotState[] {
    return [...this.slots.values()];
  }
}
