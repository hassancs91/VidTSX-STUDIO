// Reads a drive's free space for the render queue's disk floor (T16). A
// failure throws; the disk guard logs it and lets the job start.

import fs from 'fs';
import type { FreeSpaceReader } from './disk-guard';

export const readFreeSpace: FreeSpaceReader = (drive) => {
  // A bare 'D:' means "the current folder on D:"; the root is 'D:\\'.
  const root = /^[A-Z]:$/i.test(drive) ? `${drive}\\` : drive;
  const stats = fs.statfsSync(root);
  return Number(stats.bavail) * Number(stats.bsize);
};
