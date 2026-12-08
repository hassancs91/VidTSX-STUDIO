// What a confined bundle tried to load and was refused (T127): the browser's
// CSP reports and the render's download gate both land here, keyed by bundle
// id, and the job that rendered the bundle takes them when it ends.

import express from 'express';
import type { Request, Response, Router } from 'express';
import { isBundleId } from '../bundle-serve-paths';
import { REFUSAL_ROUTE } from './confined-csp';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('ConfinedBundle');

const MAX_PER_BUNDLE = 20;
const MAX_BUNDLES = 100;
const MAX_URL = 2048;

const refused = new Map<string, string[]>();

/** Record that `bundleId` was refused `url`. */
export function noteRefusal(bundleId: string, url: string): void {
  const clipped = url.slice(0, MAX_URL);
  let list = refused.get(bundleId);
  if (!list) {
    if (refused.size >= MAX_BUNDLES) refused.delete(refused.keys().next().value as string);
    list = [];
    refused.set(bundleId, list);
  }
  if (list.length < MAX_PER_BUNDLE && !list.includes(clipped)) list.push(clipped);
  log.warn('Outside TSX was refused a load', { bundleId, url: clipped });
}

/** Everything `bundleId` was refused so far, and forget it. */
export function takeRefusals(bundleId: string): string[] {
  const list = refused.get(bundleId) ?? [];
  refused.delete(bundleId);
  return list;
}

/** The blocked URL in a CSP report body (`application/csp-report`), or null. */
export function blockedUriOf(body: unknown): string | null {
  if (typeof body !== 'object' || body === null) return null;
  const report = (body as Record<string, unknown>)['csp-report'];
  if (typeof report !== 'object' || report === null) return null;
  const blocked = (report as Record<string, unknown>)['blocked-uri'];
  return typeof blocked === 'string' && blocked.length > 0 ? blocked : null;
}

/** POST <REFUSAL_ROUTE>/:bundleId — where the browser sends a confined page's CSP reports. */
export function refusalReportRouter(): Router {
  const router = express.Router();
  router.post(
    `${REFUSAL_ROUTE}/:bundleId`,
    express.json({ type: ['application/csp-report', 'application/json'], limit: '16kb' }),
    (req: Request, res: Response) => {
      const bundleId = String(req.params.bundleId);
      const blocked = blockedUriOf(req.body);
      if (!isBundleId(bundleId) || !blocked) {
        res.status(400).send('Not a report');
        return;
      }
      noteRefusal(bundleId, blocked);
      res.status(204).end();
    },
  );
  return router;
}
