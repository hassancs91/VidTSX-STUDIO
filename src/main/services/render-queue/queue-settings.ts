// Reads and writes the render queue's limits in the settings database.
// The rules about what is allowed live in queue-limits.ts.

import os from 'os';
import { getValue, setValue } from '../settings-db';
import { checkLimitsChange, limitsFromStored, type LimitsCheck, type QueueLimits } from './queue-limits';

const KEYS = { heavyAtOnce: 'renderQueueHeavyAtOnce', coresFree: 'renderQueueCoresFree', lightAtOnce: 'renderQueueLightAtOnce', diskFloorGb: 'renderQueueDiskFloorGb' } as const;

export function totalCores(): number {
  return typeof os.availableParallelism === 'function' ? os.availableParallelism() : os.cpus().length;
}

export function readQueueLimits(): QueueLimits {
  return limitsFromStored(
    {
      heavyAtOnce: getValue<unknown>(KEYS.heavyAtOnce),
      coresFree: getValue<unknown>(KEYS.coresFree),
      lightAtOnce: getValue<unknown>(KEYS.lightAtOnce),
      diskFloorGb: getValue<unknown>(KEYS.diskFloorGb),
    },
    totalCores(),
  );
}

/** Check a change and save it only when every value is allowed. */
export function saveQueueLimits(change: unknown): LimitsCheck {
  const checked = checkLimitsChange(readQueueLimits(), change, totalCores());
  if (!checked.ok) return checked;
  setValue(KEYS.heavyAtOnce, checked.limits.heavyAtOnce);
  setValue(KEYS.coresFree, checked.limits.coresFree);
  setValue(KEYS.lightAtOnce, checked.limits.lightAtOnce);
  setValue(KEYS.diskFloorGb, checked.limits.diskFloorGb);
  return checked;
}
