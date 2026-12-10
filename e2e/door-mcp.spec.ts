// App test for the door's MCP server (T34): Settings copies the Claude Code
// setup command; the real Claude Code CLI registers it on a throwaway config
// and connects (no model call); an MCP client using exactly the copied URL and
// header lists the seven tools, submits a render that shows on the Queue
// screen and finishes, and downloads it from the address the download tool
// names (T137). A new token marks the command stale and stops the old
// one; with the door off /mcp does not answer. Starts the BUILT app on its own
// throwaway profile.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { launch, mainWindow, closeApp, callApi, openQueue, row } from './helpers/app';
import { listening, openDoor, testPort } from './helpers/door';
import { claudeCli, claudeCliAvailable, commandWords } from './helpers/claude-cli';

const SHOT = `import React from 'react';
import { AbsoluteFill, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'mcp-shot', width: 320, height: 180, fps: 30, durationInFrames: 30 };
export default () => <AbsoluteFill style={{ backgroundColor: '#123', color: 'white', fontSize: 60 }}>{useCurrentFrame()}</AbsoluteFill>;
`;

type ToolReply = { isError?: boolean; content: Array<{ type: string; text: string }> };

async function mcpClient(url: string, header: string): Promise<Client> {
  const [name, ...value] = header.split(':');
  const client = new Client({ name: 'e2e-mcp', version: '1.0.0' });
  await client.connect(new StreamableHTTPClientTransport(new URL(url), { requestInit: { headers: { [name.trim()]: value.join(':').trim() } } }));
  return client;
}

test('Claude Code over MCP: setup command, tools, a render that finishes, stale after a new token', async () => {
  test.setTimeout(300_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-mcp-'));
  const claudeHome = join(profile, 'claude-home');
  mkdirSync(claudeHome, { recursive: true });
  const videos = join(profile, 'videos');
  const app = await launch(profile);
  const clients: Client[] = [];
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);

    // Settings > Outside access: copy the setup command (main writes the clipboard).
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const section = page.locator('[data-outside-access="ready"]').filter({ visible: true });
    await expect(section).toBeVisible({ timeout: 15_000 });
    await expect(section.locator('[data-claude-setup="never"]')).toBeVisible();
    await section.locator('[data-claude-setup-copy]').click();
    await expect(section.locator('[data-claude-setup="current"]')).toBeVisible();
    const command = await app.evaluate(({ clipboard }) => clipboard.readText());
    const words = commandWords(command);
    expect(words.slice(0, 6)).toEqual(['claude', 'mcp', 'add', '--scope', 'user', '--transport']);
    const url = words[words.indexOf('vidtsx') + 1];
    const header = words[words.indexOf('--header') + 1];
    expect(url).toBe(`http://127.0.0.1:${port}/mcp`);
    expect(header === `Authorization: Bearer ${token}`).toBe(true);

    // The real Claude Code CLI registers it and connects (throwaway config, no model call).
    if (claudeCliAvailable()) {
      const add = claudeCli(words.slice(1), claudeHome);
      expect(add.status, 'claude mcp add').toBe(0);
      const list = claudeCli(['mcp', 'list'], claudeHome);
      expect(list.out).toMatch(/vidtsx: http:\/\/127\.0\.0\.1:\d+\/mcp \(HTTP\) - .* Connected/);
      const get = claudeCli(['mcp', 'get', 'vidtsx'], claudeHome);
      expect(get.out).toContain('Scope: User');
      expect(get.out).toMatch(/Status: .* Connected/);
      test.info().annotations.push({ type: 'claude-cli', description: 'claude mcp add/list/get: Connected' });
      console.log(`claude mcp list (throwaway config):
${list.out.trim()}`);
    } else {
      test.info().annotations.push({ type: 'claude-cli', description: 'not installed: skipped the CLI check' });
    }

    // A client with exactly the copied URL and header sees the seven tools.
    const client = await mcpClient(url, header);
    clients.push(client);
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(['cancel', 'download', 'list', 'status', 'submit', 'submit_command', 'wait']);

    await page.keyboard.press('Escape');
    await expect(section).toBeHidden();

    // Submit through MCP: it shows on the Queue screen and finishes.
    const submitted = (await client.callTool({ name: 'submit', arguments: { source: SHOT, requestId: 'mcp-e2e-1' } })) as ToolReply;
    expect(submitted.isError, submitted.content[0]?.text).toBeFalsy();
    const jobId = (JSON.parse(submitted.content[0].text) as { job: { id: string } }).job.id;
    await openQueue(page);
    await expect(row(page, jobId)).toBeVisible({ timeout: 15_000 });
    await expect(row(page, jobId).locator('[data-render-source]')).toHaveText('Outside: claude-code');
    let ended: { ended: boolean; job: { state: string; outputFile: string } } | null = null;
    for (let i = 0; i < 4 && !ended?.ended; i++) {
      const waited = (await client.callTool({ name: 'wait', arguments: { id: jobId, seconds: 60 } }, undefined, { timeout: 70_000 })) as ToolReply;
      ended = JSON.parse(waited.content[0].text) as typeof ended;
    }
    expect(ended).toMatchObject({ ended: true, job: { state: 'done' } });
    await expect(row(page, jobId)).toHaveAttribute('data-render-status', 'done', { timeout: 15_000 });
    // The download tool names the door address and the file; that address serves it with the same header (T137).
    const dl = (await client.callTool({ name: 'download', arguments: { id: jobId } })) as ToolReply;
    expect(dl.isError, dl.content[0]?.text).toBeFalsy();
    const where = JSON.parse(dl.content[0].text) as { downloadPath: string; localPath: string; size: number };
    expect(where.downloadPath).toBe(`/v1/renders/${jobId}/file`);
    expect(statSync(where.localPath).size).toBe(where.size);
    const [hName, ...hValue] = header.split(':');
    const fetched = await fetch(new URL(where.downloadPath, url), { headers: { [hName.trim()]: hValue.join(':').trim() } });
    expect(fetched.status).toBe(200);
    expect((await fetched.arrayBuffer()).byteLength).toBe(where.size);
    // The same request id returns that job, not a second render.
    const again = (await client.callTool({ name: 'submit', arguments: { source: SHOT, requestId: 'mcp-e2e-1' } })) as ToolReply;
    expect(JSON.parse(again.content[0].text)).toMatchObject({ repeated: true, job: { id: jobId } });
    // Ended jobs cannot be cancelled.
    const cancel = (await client.callTool({ name: 'cancel', arguments: { id: jobId } })) as ToolReply;
    expect(cancel.isError).toBe(true);

    // A new token: the old command stops working and Settings says copy it again.
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    await expect(section).toBeVisible({ timeout: 15_000 });
    await section.locator('[data-outside-access-regenerate]').click();
    await expect(section.locator('[data-claude-setup="stale"]')).toBeVisible();
    await expect(section.locator('[data-claude-setup-copy]')).toHaveText('Copy the setup command again');
    await expect(mcpClient(url, header)).rejects.toThrow();
    await section.locator('[data-claude-setup-copy]').click();
    await expect(section.locator('[data-claude-setup="current"]')).toBeVisible();
    const fresh = commandWords(await app.evaluate(({ clipboard }) => clipboard.readText()));
    const freshClient = await mcpClient(fresh[fresh.indexOf('vidtsx') + 1], fresh[fresh.indexOf('--header') + 1]);
    clients.push(freshClient);
    expect((await freshClient.listTools()).tools).toHaveLength(7);

    // Door off: the MCP address does not answer at all.
    await page.keyboard.press('Escape');
    await callApi(page, 'doorSet', { enabled: false });
    expect(await listening(port)).toBe(false);
    await expect(mcpClient(url, fresh[fresh.indexOf('--header') + 1])).rejects.toThrow();
  } finally {
    for (const c of clients) await c.close().catch(() => undefined);
    await app.evaluate(({ clipboard }) => clipboard.clear()).catch(() => undefined);
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
