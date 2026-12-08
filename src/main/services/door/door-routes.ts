// Every /v1 call the door answers, in one list (each call has its own file
// under routes/).

import { app } from 'electron';
import type { DoorRoute } from './door-app';
import { healthRoute } from './routes/health';

export function doorRoutes(): DoorRoute[] {
  return [healthRoute(() => app.getVersion())];
}
