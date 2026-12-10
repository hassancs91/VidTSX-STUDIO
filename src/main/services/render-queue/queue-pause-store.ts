// Keeps the render queue's paused state in the settings database, so a
// paused queue is still paused after a restart (T18). Only a stored `true`
// means paused; anything missing or damaged reads as running.

import { getValue, setValue } from '../settings-db';

const KEY = 'renderQueuePaused';

export const queuePauseStore = {
  read(): boolean {
    return getValue<unknown>(KEY) === true;
  },
  save(paused: boolean): void {
    setValue(KEY, paused);
  },
};
