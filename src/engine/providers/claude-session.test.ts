import { describe, it, expect, vi, beforeEach } from 'vitest';
import type { Query } from '@anthropic-ai/claude-agent-sdk';

const logged: Array<{ message: string; extra: Record<string, unknown> | undefined }> = [];
vi.mock('../../logging/log-engine', () => ({
  logEngine: {
    createLogger: () => ({
      debug: () => {},
      info: () => {},
      warn: () => {},
      error: (message: string, _err: unknown, extra?: Record<string, unknown>) => { logged.push({ message, extra }); },
    }),
  },
}));

import { ClaudeSession } from './claude-session';

function fakeQuery(messages: unknown[]): Query {
  async function* run(): AsyncGenerator<unknown> {
    for (const m of messages) yield m;
  }
  const gen = run();
  return Object.assign(gen, { close: () => {} }) as unknown as Query;
}

function session(messages: unknown[]): ClaudeSession {
  return new ClaudeSession({
    providerId: 'claude-code',
    keys: { scope: null, thinkingKey: 'off', effortKey: 'default', model: 'claude-sonnet-5-5', systemPrompt: undefined },
    createQuery: () => fakeQuery(messages),
    onClosed: () => {},
    idleTimeoutMs: 60_000,
    debugHeader: 'test',
  });
}

const apiErrorAssistant = {
  type: 'assistant',
  error: 'invalid_request',
  message: { content: [{ type: 'text', text: 'API Error: 400 {"error":{"message":"model: claude-x is not supported"}} key sk-ant-api03-SECRET' }] },
};
const apiErrorResult = {
  type: 'result',
  subtype: 'success',
  is_error: true,
  terminal_reason: 'api_error',
  api_error_status: null,
  result: 'API Error: 400 model: claude-x is not supported',
};

describe('ClaudeSession result errors (STUDIO-6)', () => {
  beforeEach(() => { logged.length = 0; });

  it('logs the API error text without the key and shows a plain message', async () => {
    const s = session([apiErrorAssistant, apiErrorResult]);
    await expect(s.request('hi', 'claude-sonnet-5-5')).rejects.toThrow(/Claude refused the request/);
    const entry = logged.find((l) => l.message === 'Result-level error from SDK');
    expect(entry?.extra).toMatchObject({ terminalReason: 'api_error', apiErrorCategory: 'invalid_request', model: 'claude-sonnet-5-5' });
    expect(String(entry?.extra?.apiErrorText)).toContain('is not supported');
    expect(String(entry?.extra?.apiErrorText)).not.toContain('SECRET');
    expect(String(entry?.extra?.resultText)).toContain('is not supported');
  });

  it('falls back to the result text when the SDK sends no error category', async () => {
    const s = session([apiErrorResult]);
    await expect(s.request('hi', 'claude-sonnet-5-5')).rejects.toThrow(/is not supported/);
    const entry = logged.find((l) => l.message === 'Result-level error from SDK');
    expect(entry?.extra?.apiErrorCategory).toBeUndefined();
  });

  it('resolves a normal run without logging an error', async () => {
    const s = session([
      { type: 'assistant', message: { content: [{ type: 'text', text: 'hello' }] } },
      { type: 'result', subtype: 'success', is_error: false, result: 'hello', num_turns: 1 },
    ]);
    const res = await s.request('hi', 'claude-sonnet-5-5');
    expect(res.text).toBe('hello');
    expect(logged).toHaveLength(0);
    s.close();
  });
});
