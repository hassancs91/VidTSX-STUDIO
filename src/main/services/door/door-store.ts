// Settings > Outside access in the settings database. The token sits under
// an encrypted key (settings-db ENCRYPTED_KEYS, safeStorage).

import { getValue, setValue } from '../settings-db';
import { storedPortOrDefault } from './door-port';
import type { DoorStoreLike } from './door-controller';

const ENABLED = 'doorEnabled';
const PORT = 'doorPort';
const TOKEN = 'doorToken';
const COPIED_SETUP = 'doorCopiedSetup';

export const doorStore: DoorStoreLike = {
  // Only an explicit true turns it on (secure default: off).
  readEnabled: () => getValue<unknown>(ENABLED) === true,
  writeEnabled: (on) => setValue(ENABLED, on),
  readPort: () => storedPortOrDefault(getValue<unknown>(PORT)),
  writePort: (port) => setValue(PORT, port),
  readToken: () => {
    const v = getValue<unknown>(TOKEN);
    if (typeof v !== 'object' || v === null) return null;
    const { token, createdAt } = v as { token?: unknown; createdAt?: unknown };
    return typeof token === 'string' && token.length >= 32 ? { token, createdAt: typeof createdAt === 'number' ? createdAt : 0 } : null;
  },
  writeToken: (token, createdAt) => setValue(TOKEN, { token, createdAt }),
  readCopiedSetup: () => {
    const v = getValue<unknown>(COPIED_SETUP);
    return typeof v === 'string' ? v : null;
  },
  writeCopiedSetup: (fingerprint) => setValue(COPIED_SETUP, fingerprint),
};
