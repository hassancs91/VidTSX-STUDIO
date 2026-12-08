// Checks the renderer's "install the update" request (T26): nothing, or { force: boolean }.

export type InstallRequestCheck = { ok: true; force: boolean } | { ok: false; error: string };

export function checkInstallRequest(data: unknown): InstallRequestCheck {
  if (data === undefined || data === null) return { ok: true, force: false };
  if (typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'The install request is not valid.' };
  const keys = Object.keys(data);
  if (keys.some((k) => k !== 'force')) return { ok: false, error: 'The install request is not valid.' };
  const force = (data as { force?: unknown }).force;
  if (force === undefined) return { ok: true, force: false };
  if (typeof force !== 'boolean') return { ok: false, error: '"Install now" must be yes or no.' };
  return { ok: true, force };
}
