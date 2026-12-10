// The one command that registers the door's MCP server with Claude Code (T34),
// for Settings' copy button. User scope, so a session in any repo sees it.
// The text holds the token: it goes to the clipboard only, never to a log.

import { createHash } from 'crypto';
import { MCP_PATH } from './door-mcp-route';

export const MCP_SERVER_NAME = 'vidtsx';

export function claudeSetupCommand(port: number, token: string): string {
  return `claude mcp add --scope user --transport http ${MCP_SERVER_NAME} http://127.0.0.1:${port}${MCP_PATH} --header "Authorization: Bearer ${token}"`;
}

/** What the copied command was made from (port + a short hash of the token),
 *  so Settings can tell when it no longer matches. Never the token itself. */
export function setupFingerprint(port: number, token: string): string {
  return `${port}:${createHash('sha256').update(token).digest('hex').slice(0, 16)}`;
}
