// T37 / D9: a command's approval is given only in the app. No door file can
// reach the approval service or the approved list's writer, and no MCP tool
// or HTTP route is about approving.
import { readdirSync, readFileSync, statSync } from 'fs';
import path from 'path';
import { describe, expect, it } from 'vitest';
import { DOOR_TOOL_NAMES } from './mcp/door-mcp-tools';

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const full = path.join(dir, name);
    return statSync(full).isDirectory() ? files(full) : /\.ts$/.test(name) && !/\.test\.ts$/.test(name) ? [full] : [];
  });
}

describe('approval only in the app (T37)', () => {
  const doorFiles = files(__dirname);

  it('no door file imports the approval service, the ask answers or the approved list writer', () => {
    const offenders = doorFiles.filter((f) => {
      const text = readFileSync(f, 'utf8');
      return /own-command\/(approvals|approvals-app|approval-rules)['"]/.test(text) || /saveApprovals|\.approve\(|amendWaiting/.test(text);
    });
    expect(offenders).toEqual([]);
  });

  it('no MCP tool and no route is about approving', () => {
    expect(DOOR_TOOL_NAMES.filter((n) => /approv|allow|trust/i.test(n))).toEqual([]);
    const routeText = doorFiles.filter((f) => f.includes(`${path.sep}routes${path.sep}`)).map((f) => readFileSync(f, 'utf8')).join('\n');
    expect(routeText).not.toMatch(/['"`][^'"`]*approv[^'"`]*['"`]\s*,/i);
  });
});
