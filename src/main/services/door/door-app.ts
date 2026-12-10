// The door's HTTP app: the checks (door-guard.ts), the request log, the JSON
// body (2 MB cap), the /v1 calls, /mcp (T34), and plain errors. Routes come from the caller
// so each call lives in its own file under routes/.

import express, { type ErrorRequestHandler, type Router } from 'express';
import { MAX_BODY_BYTES, refuseLargeBodies, refuseWebPages, requireToken, sendError } from './door-guard';
import { logRequests, type DoorLog } from './door-request-log';

export type DoorRoute = (v1: Router) => void;

export interface DoorAppDeps {
  /** The current token, read on every request (a regenerate applies at once). */
  getToken: () => string | null;
  log: DoorLog & { warn(message: string, meta?: Record<string, unknown>): void };
  routes: DoorRoute[];
  /** Calls outside /v1 (the MCP server at /mcp, T34); same checks. */
  rootRoutes?: DoorRoute[];
}

export function createDoorApp(deps: DoorAppDeps): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('etag', false);
  app.use(logRequests(deps.log));
  app.use(refuseWebPages);
  app.use(requireToken(deps.getToken));
  app.use(refuseLargeBodies);
  // Every body is read as JSON, whatever its type, so the 2 MB cap holds for all.
  app.use(express.json({ limit: MAX_BODY_BYTES, type: () => true, strict: true }));

  const v1 = express.Router();
  for (const route of deps.routes) route(v1);
  app.use('/v1', v1);
  const root = express.Router();
  for (const route of deps.rootRoutes ?? []) route(root);
  app.use(root);

  app.use((_req, res) => sendError(res, 404, 'There is no such call.'));
  const onError: ErrorRequestHandler = (err: unknown, _req, res, _next) => {
    const type = typeof err === 'object' && err !== null ? (err as { type?: unknown }).type : undefined;
    if (type === 'entity.too.large') {
      res.locals.refusal = 'size';
      sendError(res, 413, 'The request body is over 2 MB.');
      return;
    }
    if (type === 'entity.parse.failed') {
      sendError(res, 400, 'The request body is not valid JSON.');
      return;
    }
    deps.log.warn('Door call failed', { error: err instanceof Error ? err.message : String(err) });
    if (!res.headersSent) sendError(res, 500, 'Something went wrong in the app. See its log for details.');
  };
  app.use(onError);
  return app;
}
