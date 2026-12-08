// The door's checks before any call runs, in this order: a request from a web
// page (it carries an Origin header) is refused with 403; a missing or wrong
// token with 401, health included; a body over 2 MB with 413. Only then is the
// body read.

import type { NextFunction, Request, Response } from 'express';
import { bearerToken, tokensMatch } from './door-token';

export const MAX_BODY_BYTES = 2 * 1024 * 1024;

/** A plain JSON error, the same shape for every refusal. */
export function sendError(res: Response, status: number, error: string): void {
  res.status(status).json({ error });
}

export function refuseWebPages(req: Request, res: Response, next: NextFunction): void {
  if (req.headers.origin !== undefined) {
    res.locals.refusal = 'origin';
    sendError(res, 403, 'Calls from a web page are not allowed.');
    return;
  }
  next();
}

export function requireToken(getToken: () => string | null) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const expected = getToken();
    if (!expected || !tokensMatch(bearerToken(req.headers.authorization), expected)) {
      res.locals.refusal = 'token';
      res.setHeader('WWW-Authenticate', 'Bearer');
      sendError(res, 401, 'A valid token is needed. Copy it from Settings > Outside access.');
      return;
    }
    next();
  };
}

/** A declared length over the cap is refused before the body is parsed (only
 *  token holders get here; Node discards the unread rest, so the caller sees
 *  the 413 instead of a reset). */
export function refuseLargeBodies(req: Request, res: Response, next: NextFunction): void {
  const declared = Number(req.headers['content-length'] ?? 0);
  if (Number.isFinite(declared) && declared > MAX_BODY_BYTES) {
    res.locals.refusal = 'size';
    sendError(res, 413, 'The request body is over 2 MB.');
    return;
  }
  next();
}
