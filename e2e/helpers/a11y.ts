// The accessibility scan (axe-core) the app tests use.
import type { Page } from '@playwright/test';
import { AxeBuilder } from '@axe-core/playwright';

/** Serious and critical violations in what is shown (or in `within` only), as
 *  "rule (impact): target - summary". */
export async function seriousViolations(page: Page, within?: string): Promise<string[]> {
  // Legacy mode: the default opens a blank page to merge frame results, which an
  // Electron window cannot do ("Target.createTarget: Not supported").
  const builder = new AxeBuilder({ page }).setLegacyMode(true);
  const result = await (within ? builder.include(within) : builder).analyze();
  return result.violations
    .filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .flatMap((v) => v.nodes.map((n) => `${v.id} (${v.impact}): ${n.target.join(' ')} - ${(n.failureSummary ?? '').replace(/\s+/g, ' ').slice(0, 200)}`));
}
