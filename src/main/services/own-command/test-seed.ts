// App tests only (T36): the unpackaged app can start with approved commands
// read from the JSON file VIDTSX_E2E_COMMAND_APPROVALS names, since the
// approval screen comes later (T37). A packaged app never reads it.

import fs from 'fs';
import { app } from 'electron';
import { ownCommandSettings, parseApprovals } from './own-command-settings';

export function seedApprovalsForTests(): void {
  const file = app.isPackaged ? undefined : process.env.VIDTSX_E2E_COMMAND_APPROVALS;
  if (!file) return;
  ownCommandSettings.saveApprovals(parseApprovals(JSON.parse(fs.readFileSync(file, 'utf8')) as unknown));
}
