// POST /mcp (T34): the door's MCP server over Streamable HTTP, stateless - a
// new server and transport for every request, answered as plain JSON. It sits
// behind the same checks as /v1 (door-app.ts: no Origin header, the token,
// the 2 MB cap), so a wrong token never reaches it. GET and DELETE (an event
// stream, a session end) have nothing to do without sessions: 405.

import type { Request, RequestHandler } from 'express';
import type { DoorRoute } from '../door-app';
import { registerDoorTools, type DoorToolDeps } from './door-mcp-tools';

export const MCP_PATH = '/mcp';
const DEFAULT_CALLER = 'claude-code';

/** X-Caller-Name when the client sends one, else "claude-code". */
export function mcpCallerName(req: Pick<Request, 'headers'>): string {
  const raw = req.headers['x-caller-name'];
  const name = (Array.isArray(raw) ? raw[0] : raw ?? '').replace(/[\u0000-\u001f\u007f]/g, '').trim();
  return name.slice(0, 60) || DEFAULT_CALLER;
}

const notAllowed: RequestHandler = (_req, res) => {
  res.status(405).set('Allow', 'POST').json({ jsonrpc: '2.0', error: { code: -32000, message: 'Only POST is used here (no sessions).' }, id: null });
};

export function doorMcpRoute(deps: DoorToolDeps & { version: () => string }): DoorRoute {
  return (root) => {
    root.post(MCP_PATH, async (req, res, next) => {
      try {
        // Loaded on first use, never at app start.
        const [{ McpServer }, { StreamableHTTPServerTransport }] = await Promise.all([
          import('@modelcontextprotocol/sdk/server/mcp.js'),
          import('@modelcontextprotocol/sdk/server/streamableHttp.js'),
        ]);
        const server = new McpServer({ name: 'vidtsx', version: deps.version() });
        registerDoorTools(server, deps, mcpCallerName(req));
        const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
        res.on('close', () => {
          void transport.close();
          void server.close();
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, req.body);
      } catch (err) {
        next(err);
      }
    });
    root.get(MCP_PATH, notAllowed);
    root.delete(MCP_PATH, notAllowed);
  };
}
