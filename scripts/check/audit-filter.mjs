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
 * Checks the allowlist file's entries: each needs an advisory id, the package it
 * was accepted for, and a reason. Throws with the offending entry otherwise.
 * @param {unknown} list the `ignore` array of audit-allowlist.json
 * @returns {{ id: string, package: string, reason: string }[]}
 */
export function validateAllowlist(list) {
  if (!Array.isArray(list)) throw new Error('audit-allowlist.json: "ignore" must be an array');
  list.forEach((entry, i) => {
    const e = /** @type {Record<string, unknown>} */ (entry ?? {});
    for (const field of ['id', 'package', 'reason']) {
      if (typeof e[field] !== 'string' || e[field] === '') {
        throw new Error(`audit-allowlist.json: entry ${i} (${String(e.id ?? '?')}) has no "${field}"`);
      }
    }
  });
  return /** @type {{ id: string, package: string, reason: string }[]} */ (list);
}

/**
 * An allowlist entry covers a finding only when both the advisory id and the
 * package match. An entry without a package matches by id alone (kept for the
 * pure tests; the real file is checked by validateAllowlist, which requires it).
 * @param {{ id: string, pkg?: string }} finding
 * @param {{ id: string, package?: string }} entry
 */
function covers(entry, finding) {
  return entry.id === finding.id && (entry.package === undefined || entry.package === finding.pkg);
}

/**
 * @param {{ id: string, pkg?: string }[]} findings
 * @param {{ id: string, package?: string, reason: string }[]} allowlist
 */
export function splitByAllowlist(findings, allowlist) {
  const isAllowed = (f) => allowlist.some((a) => covers(a, f));
  return {
    blocking: findings.filter((f) => !isAllowed(f)),
    ignored: findings.filter((f) => isAllowed(f)),
    stale: allowlist.filter((a) => !findings.some((f) => covers(a, f))),
  };
}

/**
 * The lines that make the dependency scan fail: every blocking finding, and
 * every stale allowlist entry (an accepted risk must not outlive the finding).
 * @param {{ blocking: { id: string, pkg?: string, severity: string, title: string }[], stale: { id: string, package?: string }[] }} split
 * @returns {string[]}
 */
export function scanFailures(split) {
  return [
    ...split.blocking.map((f) => `FOUND    ${f.severity.padEnd(8)} ${f.id}  ${f.pkg ?? ''}  ${f.title}`),
    ...split.stale.map(
      (s) => `STALE    allowlist entry ${s.id} (${s.package ?? 'any package'}) no longer matches a finding; remove it from scripts/check/audit-allowlist.json`,
    ),
  ];
}
