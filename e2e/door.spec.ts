// App test for the door (T28): Settings > Outside access turns a local API on
// and off. Starts the BUILT app on its own throwaway profile; calls the door
// over plain HTTP like a script would.
import { test, expect } from '@playwright/test';
import http from 'node:http';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, listening, testPort } from './helpers/door';

interface DoorState { enabled: boolean; running: boolean; port: number; hasToken: boolean; problem?: string }

test('the door: off by default, health with the token, regenerate, busy port', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-'));
  const app = await launch(profile);
  let blocker: http.Server | null = null;
  try {
    const page = await mainWindow(app);
    const port = await testPort();

    // Off by default: nothing listens, no token.
    const first = await callApi<{ state: DoorState }>(page, 'doorStateGet');
    expect(first.state).toMatchObject({ enabled: false, running: false, port: 47811, hasToken: false });
    expect(JSON.stringify(first)).not.toMatch(/"token"/);
    expect(await listening(47811)).toBe(false);

    // A bad port is refused plainly.
    const bad = await callApi<{ success: boolean; error?: string }>(page, 'doorSet', { port: 'abc' });
    expect(bad).toMatchObject({ success: false, error: 'The port must be a whole number from 1024 to 65535.' });

    // On: health answers with the version, with the token only.
    const on = await callApi<{ success: boolean; state: DoorState }>(page, 'doorSet', { port, enabled: true });
    expect(on.state).toMatchObject({ enabled: true, running: true, port, hasToken: true });
    expect(JSON.stringify(on)).not.toMatch(/"token"/);
    const token = (await callApi<{ token: string }>(page, 'doorTokenShow')).token;
    const version = await app.evaluate(({ app: a }) => a.getVersion());
    const health = await doorCall(port, '/v1/health', { token });
    expect(health.status).toBe(200);
    expect(health.json()).toEqual({ ok: true, version });
    expect((await doorCall(port, '/v1/health')).status).toBe(401);
    expect((await doorCall(port, '/v1/health', { token, headers: { Origin: 'https://example.com' } })).status).toBe(403);

    // Regenerate: the old token stops at once.
    const regen = await callApi<{ success: boolean }>(page, 'doorTokenRegenerate');
    expect(regen.success).toBe(true);
    expect((await doorCall(port, '/v1/health', { token })).status).toBe(401);
    const fresh = (await callApi<{ token: string }>(page, 'doorTokenShow')).token;
    expect(fresh).not.toBe(token);
    expect((await doorCall(port, '/v1/health', { token: fresh })).status).toBe(200);

    // Off: nothing listens.
    await callApi(page, 'doorSet', { enabled: false });
    expect(await listening(port)).toBe(false);

    // A busy port: the door stays off and says which port; another port works.
    const busyPort = port + 1;
    blocker = http.createServer((_q, r) => r.end());
    await new Promise<void>((r) => blocker!.listen(busyPort, '127.0.0.1', () => r()));
    await callApi(page, 'doorSet', { port: busyPort });
    const busy = await callApi<{ success: boolean; error?: string; state: DoorState }>(page, 'doorSet', { enabled: true });
    expect(busy.success).toBe(false);
    expect(busy.error).toContain(`Port ${busyPort} is busy`);
    expect(busy.state).toMatchObject({ running: false, enabled: false });
    const moved = await callApi<{ success: boolean; state: DoorState }>(page, 'doorSet', { port: busyPort + 1, enabled: true });
    expect(moved.state).toMatchObject({ running: true, port: busyPort + 1 });
    expect((await doorCall(busyPort + 1, '/v1/health', { token: fresh })).status).toBe(200);

    // Settings > Outside access shows the section, the token only after Show.
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const row = page.locator('[data-outside-access="ready"]').filter({ visible: true });
    await expect(row).toBeVisible({ timeout: 15_000 });
    await expect(row.locator('[data-outside-access-token]')).toHaveCount(0);
    await row.locator('[data-outside-access-show]').click();
    await expect(row.locator('[data-outside-access-token]')).toHaveText(fresh);
  } finally {
    if (blocker) await new Promise<void>((r) => blocker!.close(() => r()));
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
