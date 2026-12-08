// Test helper: one raw HTTP request to a local door (no Origin unless given),
// so the tests see exactly what a script would send.

import http from 'http';

export interface RawResponse {
  status: number;
  headers: http.IncomingHttpHeaders;
  body: string;
  json: () => unknown;
}

export function rawRequest(
  port: number,
  opts: { method?: string; path: string; headers?: Record<string, string>; body?: string | Buffer },
): Promise<RawResponse> {
  return new Promise((resolve, reject) => {
    const req = http.request(
      { host: '127.0.0.1', port, method: opts.method ?? 'GET', path: opts.path, headers: opts.headers },
      (res) => {
        const chunks: Buffer[] = [];
        res.on('data', (c: Buffer) => chunks.push(c));
        res.on('end', () => {
          const body = Buffer.concat(chunks).toString('utf8');
          resolve({ status: res.statusCode ?? 0, headers: res.headers, body, json: () => JSON.parse(body) as unknown });
        });
      },
    );
    // The server may answer (413) and close before the whole body is sent:
    // the answer counts, the reset after it does not.
    let answered: RawResponse | null = null;
    req.on('response', (res) => {
      answered = { status: res.statusCode ?? 0, headers: res.headers, body: '', json: () => ({}) };
    });
    req.on('error', (err) => (answered ? resolve(answered) : reject(err)));
    if (opts.body !== undefined) req.write(opts.body);
    req.end();
  });
}
