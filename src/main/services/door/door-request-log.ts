// One log line per door request (PLAN step 5): caller name, call, job id,
// result. Never the token, headers or body.

import type { NextFunction, Request, Response } from 'express';

export interface DoorLog {
  info(message: string, meta?: Record<string, unknown>): void;
}

const MAX_CALLER = 60;

/** The caller's own name for itself (unverified), cut to 60 characters. */
export function callerNameOf(req: Pick<Request, 'headers'>): string {
  const raw = req.headers['x-caller-name'];
  const name = (Array.isArray(raw) ? raw[0] : raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return name.slice(0, MAX_CALLER) || 'unnamed';
}

export function logRequests(log: DoorLog) {
  return (req: Request, res: Response, next: NextFunction): void => {
    res.on('finish', () => {
      const jobId = typeof res.locals.jobId === 'string' ? res.locals.jobId : undefined;
      log.info('Door request', {
        caller: callerNameOf(req),
        call: `${req.method} ${req.path}`.slice(0, 200),
        ...(jobId ? { jobId } : {}),
        status: res.statusCode,
        ...(typeof res.locals.refusal === 'string' ? { refused: res.locals.refusal } : {}),
      });
    });
    next();
  };
}
