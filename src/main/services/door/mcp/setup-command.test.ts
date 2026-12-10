import { describe, expect, it } from 'vitest';
import { claudeSetupCommand, setupFingerprint } from './setup-command';

describe('the Claude Code setup command', () => {
  it('registers the door at the current port for every repo, with the token header', () => {
    const token = 'a'.repeat(43);
    expect(claudeSetupCommand(47811, token)).toBe(
      `claude mcp add --scope user --transport http vidtsx http://127.0.0.1:47811/mcp --header "Authorization: Bearer ${token}"`,
    );
    expect(claudeSetupCommand(50123, token)).toContain('127.0.0.1:50123/mcp');
  });

  it('fingerprints port + token without holding the token', () => {
    const token = 'b'.repeat(43);
    const fp = setupFingerprint(47811, token);
    expect(fp).not.toContain(token);
    expect(fp).toBe(setupFingerprint(47811, token));
    expect(fp).not.toBe(setupFingerprint(47812, token));
    expect(fp).not.toBe(setupFingerprint(47811, 'c'.repeat(43)));
  });
});
