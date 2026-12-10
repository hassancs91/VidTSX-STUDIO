// Providers billed to the user's own plan, never per request (RT-1, 1.5 test
// run). The usage logger stores a notional API price for their rows; every
// place that shows or sums money reads them as $0 through this list, so the
// request table, the by-agent table and the Cost chart agree.

export const PLAN_PROVIDERS: readonly string[] = ['claude-subscription', 'gemini-cli', 'codex-cli'];

export function isPlanProvider(provider: string): boolean {
  return PLAN_PROVIDERS.includes(provider) || provider.endsWith('-subscription');
}

/** The same rule as SQL, over the `provider` column: billed cost per row. */
export const BILLED_COST_SQL =
  `CASE WHEN provider IN (${PLAN_PROVIDERS.map((p) => `'${p}'`).join(', ')}) ` +
  `OR provider LIKE '%-subscription' THEN 0 ELSE cost_usd END`;
