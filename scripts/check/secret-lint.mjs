// Runs secretlint's recommended rule set over text sources and returns the
// findings with secrets masked. Findings are matched to the allowlist by name:
// `<ruleId>|<path>` (the same key for the working tree and the history).
import { lintSource } from '@secretlint/core';
import { creator as presetRecommend } from '@secretlint/secretlint-rule-preset-recommend';

const CONFIG = { rules: [{ id: '@secretlint/secretlint-rule-preset-recommend', rule: presetRecommend }] };

/**
 * @param {{ label: string, path: string, content: string }[]} sources
 * @returns {Promise<{ key: string, label: string, ruleId: string, line: number, message: string }[]>}
 */
export async function findSecrets(sources) {
  const findings = [];
  for (const src of sources) {
    const result = await lintSource({
      source: { filePath: src.path, content: src.content, contentType: 'text' },
      options: { config: CONFIG, maskSecrets: true, noPhysicFilePath: true },
    });
    for (const m of result.messages) {
      findings.push({
        key: `${m.ruleId}|${src.path}`,
        label: src.label,
        ruleId: m.ruleId,
        line: m.loc.start.line,
        message: m.message,
      });
    }
  }
  return findings;
}

/**
 * @param {{ key: string }[]} findings
 * @param {{ key: string, reason: string }[]} allowlist
 */
export function splitSecretFindings(findings, allowlist) {
  const allowed = new Set(allowlist.map((a) => a.key));
  return {
    blocking: findings.filter((f) => !allowed.has(f.key)),
    ignored: findings.filter((f) => allowed.has(f.key)),
  };
}
