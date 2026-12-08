// The door's on/off state (T28): turn on (make a token on first use, listen on
// 127.0.0.1), turn off, change the port, show and regenerate the token. One
// change at a time. Electron, the settings database and the server are passed
// in, so these rules are tested without the app.

import type { RequestListener } from 'http';
import type { DoorState } from '../../../shared/ipc/types';
import { checkDoorPort } from './door-port';
import type { ListenResult } from './door-listen';
import { newDoorToken } from './door-token';
import { claudeSetupCommand, setupFingerprint } from './mcp/setup-command';

export interface DoorStoreLike {
  readEnabled(): boolean;
  writeEnabled(on: boolean): void;
  readPort(): number;
  writePort(port: number): void;
  readToken(): { token: string; createdAt: number } | null;
  writeToken(token: string, createdAt: number): void;
  /** setupFingerprint() of the last copied Claude Code command (T34). */
  readCopiedSetup(): string | null;
  writeCopiedSetup(fingerprint: string): void;
}

export interface DoorControllerDeps {
  store: DoorStoreLike;
  /** The OS keystore can encrypt the token (safeStorage). */
  canEncrypt: () => boolean;
  /** The HTTP app; it reads the token through the getter on every request. */
  buildHandler: (getToken: () => string | null) => RequestListener;
  listen: (handler: RequestListener, port: number) => Promise<ListenResult>;
  close: (server: Extract<ListenResult, { ok: true }>['server']) => Promise<void>;
  now: () => number;
  log: { info(m: string, meta?: Record<string, unknown>): void; warn(m: string, meta?: Record<string, unknown>): void };
}

export type DoorChange = { success: true; state: DoorState } | { success: false; error: string; state: DoorState };

const NO_KEYSTORE = 'This computer cannot store the token safely (no system keystore), so the door stays off.';

export function createDoorController(deps: DoorControllerDeps) {
  let server: Extract<ListenResult, { ok: true }>['server'] | null = null;
  let token: { token: string; createdAt: number } | null = null;
  let problem: string | undefined;
  let chain: Promise<unknown> = Promise.resolve();

  const serial = <T>(fn: () => Promise<T>): Promise<T> => {
    const run = chain.then(fn, fn);
    chain = run.catch(() => undefined);
    return run;
  };

  const loadToken = () => {
    if (!token) token = deps.store.readToken();
    return token;
  };

  /** never copied / matches the current port and token / copied before a change. */
  const setupCommand = (t: { token: string } | null): DoorState['setupCommand'] => {
    const copied = deps.store.readCopiedSetup();
    if (!t || copied === null) return 'never';
    return copied === setupFingerprint(deps.store.readPort(), t.token) ? 'current' : 'stale';
  };

  const state = (): DoorState => {
    const t = loadToken();
    return {
      setupCommand: setupCommand(t),
      enabled: deps.store.readEnabled(),
      running: server !== null,
      port: deps.store.readPort(),
      hasToken: t !== null,
      tokenCreatedAt: t?.createdAt ?? 0,
      ...(problem ? { problem } : {}),
    };
  };

  const ensureToken = (): boolean => {
    if (loadToken()) return true;
    if (!deps.canEncrypt()) return false;
    const created = { token: newDoorToken(), createdAt: deps.now() };
    deps.store.writeToken(created.token, created.createdAt);
    token = created;
    deps.log.info('Door token created');
    return true;
  };

  const stopServer = async () => {
    if (!server) return;
    const s = server;
    server = null;
    await deps.close(s);
  };

  /** Listen on the saved port; a failure leaves the door off with the reason. */
  const startServer = async (): Promise<string | null> => {
    if (!ensureToken()) return NO_KEYSTORE;
    const port = deps.store.readPort();
    const result = await deps.listen(deps.buildHandler(() => token?.token ?? null), port);
    if (!result.ok) {
      deps.log.warn('Door could not start', { port, busy: result.busy });
      return result.error;
    }
    server = result.server;
    deps.log.info('Door listening', { host: '127.0.0.1', port: result.port });
    return null;
  };

  const fail = (error: string): DoorChange => ({ success: false, error, state: state() });

  return {
    state,

    /** At launch: open the door if the user left it on. */
    startAtLaunch: (): Promise<DoorState> =>
      serial(async () => {
        if (!deps.store.readEnabled() || server) return state();
        problem = (await startServer()) ?? undefined;
        return state();
      }),

    set: (change: unknown): Promise<DoorChange> =>
      serial(async () => {
        if (typeof change !== 'object' || change === null || Array.isArray(change)) return fail('The change is missing.');
        const c = change as Record<string, unknown>;
        if (c.enabled !== undefined && typeof c.enabled !== 'boolean') return fail('On or off must be true or false.');
        if (c.port !== undefined) {
          const port = checkDoorPort(c.port);
          if (!port.ok) return fail(port.error);
          if (port.port !== deps.store.readPort()) {
            deps.store.writePort(port.port);
            if (server) {
              await stopServer();
              problem = (await startServer()) ?? undefined;
              if (problem) {
                deps.store.writeEnabled(false);
                return fail(problem);
              }
            }
          }
        }
        if (c.enabled === true && !server) {
          problem = (await startServer()) ?? undefined;
          if (problem) {
            deps.store.writeEnabled(false);
            return fail(problem);
          }
          deps.store.writeEnabled(true);
        } else if (c.enabled === false) {
          await stopServer();
          problem = undefined;
          deps.store.writeEnabled(false);
          deps.log.info('Door turned off');
        }
        return { success: true, state: state() };
      }),

    /** The token, for Settings' Show button only. */
    revealToken: (): string | null => loadToken()?.token ?? null,

    /** The Claude Code setup command for the current port and token (for the
     *  clipboard only); remembers it was copied. Null before the first token. */
    copySetupCommand: (): string | null => {
      const t = loadToken();
      if (!t) return null;
      const port = deps.store.readPort();
      deps.store.writeCopiedSetup(setupFingerprint(port, t.token));
      return claudeSetupCommand(port, t.token);
    },

    /** A new token; the old one stops working on the next request. */
    regenerate: (): Promise<DoorChange> =>
      serial(async () => {
        if (!deps.canEncrypt()) return fail(NO_KEYSTORE);
        const created = { token: newDoorToken(), createdAt: deps.now() };
        deps.store.writeToken(created.token, created.createdAt);
        token = created;
        deps.log.info('Door token regenerated');
        return { success: true, state: state() };
      }),

    /** Quit: close the server and its connections. */
    stop: (): Promise<void> => serial(stopServer),
  };
}

export type DoorController = ReturnType<typeof createDoorController>;
