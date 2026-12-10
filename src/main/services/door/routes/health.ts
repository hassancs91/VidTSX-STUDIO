// GET /v1/health: the app is up; answers with its version (token needed, T28).

import type { DoorRoute } from '../door-app';

export function healthRoute(version: () => string): DoorRoute {
  return (v1) => {
    v1.get('/health', (_req, res) => {
      res.json({ ok: true, version: version() });
    });
  };
}
