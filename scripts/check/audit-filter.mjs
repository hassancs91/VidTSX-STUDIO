// Pure logic for the dependency scan: turns `npm audit --json` output into the
// list of serious advisories (high or critical) that are not on the allowlist.
// Kept apart from the npm call so it can be tested without the network.

export const SERIOUS = new Set(['high', 'critical']);

/** Advisory id from its URL, e.g. https://github.com/advisories/GHSA-xxxx → GHSA-xxxx. */
export function advisoryId(url) {
  const m = /(GHSA-[a-z0-9-]+)/i.exec(String(url ?? ''));
  return m ? m[1] : String(url ?? '');
}

/**
 * @param {unknown} report parsed `npm audit --json` output (npm 7+ format)
 * @returns {{ id: string, pkg: string, severity: string, title: string }[]} one entry per advisory+package
 */
export function seriousAdvisories(report) {
  if (!report || typeof report !== 'object' || !('vulnerabilities' in report)) {
    throw new Error('npm audit output has no "vulnerabilities" field');
  }
  const vulns = /** @type {Record<string, { via?: unknown[] }>} */ (report.vulnerabilities ?? {});
  const seen = new Map();
  for (const [pkg, v] of Object.entries(vulns)) {
    for (const via of v.via ?? []) {
      // A string entry means "vulnerable through another package"; that package has its own entry.
      if (!via || typeof via !== 'object') continue;
      const adv = /** @type {{ url?: string, severity?: string, title?: string, name?: string }} */ (via);
      if (!SERIOUS.has(String(adv.severity))) continue;
      const id = advisoryId(adv.url);
      const key = `${id}|${adv.name ?? pkg}`;
      if (!seen.has(key)) seen.set(key, { id, pkg: adv.name ?? pkg, severity: String(adv.severity), title: String(adv.title ?? '') });
    }
  }
  return [...seen.values()].sort((a, b) => a.id.localeCompare(b.id));
}

/**
 * @param {{ id: string }[]} findings
 * @param {{ id: string, reason: string }[]} allowlist
 */
export function splitByAllowlist(findings, allowlist) {
  const allowed = new Set(allowlist.map((a) => a.id));
  return {
    blocking: findings.filter((f) => !allowed.has(f.id)),
    ignored: findings.filter((f) => allowed.has(f.id)),
    stale: allowlist.filter((a) => !findings.some((f) => f.id === a.id)),
  };
}
