// Reads an own-command job's stored command (T36). A value that is not the
// expected shape reads as "no command", so a damaged row can never run
// something it did not hold.

import type { OwnCommandSpec } from '../../../shared/ipc/types';

export function parseOwnCommand(raw: string | null): OwnCommandSpec | undefined {
  if (!raw) return undefined;
  try {
    const v: unknown = JSON.parse(raw);
    if (typeof v !== 'object' || v === null) return undefined;
    const { folder, program, args, output } = v as Record<string, unknown>;
    if (typeof folder !== 'string' || typeof program !== 'string') return undefined;
    if (!Array.isArray(args) || !args.every((a): a is string => typeof a === 'string')) return undefined;
    if (output !== undefined && typeof output !== 'string') return undefined;
    return { folder, program, args, ...(output !== undefined ? { output } : {}) };
  } catch {
    return undefined;
  }
}
