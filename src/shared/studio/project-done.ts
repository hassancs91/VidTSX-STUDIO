// Normalization for a Studio project's optional `doneAt` ISO timestamp.
// Absent = not done. Any malformed or non-string value is dropped.

const ISO_DATE_START = /^\d{4}-\d{2}-\d{2}/;

export function normalizeDoneAt(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!trimmed || !ISO_DATE_START.test(trimmed)) return undefined;
  const ms = Date.parse(trimmed);
  if (!Number.isFinite(ms)) return undefined;
  return new Date(ms).toISOString();
}
