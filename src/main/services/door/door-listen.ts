// Starts and stops the door's HTTP server on 127.0.0.1 only (D8: no "listen
// on the network" in 1.6.0). A taken port comes back as `busy`, never a throw.

import http from 'http';
import type { RequestListener } from 'http';

export const DOOR_HOST = '127.0.0.1';

export type ListenResult =
  | { ok: true; server: http.Server; port: number }
  | { ok: false; busy: boolean; error: string };

export function listenOnLocalhost(handler: RequestListener, port: number): Promise<ListenResult> {
  return new Promise((resolve) => {
    const server = http.createServer(handler);
    // Slow or idle clients cannot hold sockets for ever; streams set their own.
    server.headersTimeout = 30_000;
    server.requestTimeout = 0;
    const onError = (err: NodeJS.ErrnoException) => {
      server.removeListener('listening', onListening);
      const busy = err.code === 'EADDRINUSE' || err.code === 'EACCES';
      resolve({
        ok: false,
        busy,
        error: busy ? `Port ${port} is busy (another program uses it). Pick another port.` : `Outside access could not start on port ${port}. Try another port.`,
      });
    };
    const onListening = () => {
      server.removeListener('error', onError);
      const address = server.address();
      resolve({ ok: true, server, port: typeof address === 'object' && address ? address.port : port });
    };
    server.once('error', onError);
    server.once('listening', onListening);
    server.listen({ host: DOOR_HOST, port, exclusive: true });
  });
}

/** Close the server and every open connection (streams and waits included). */
export function closeServer(server: http.Server): Promise<void> {
  return new Promise((resolve) => {
    server.close(() => resolve());
    server.closeAllConnections();
  });
}
