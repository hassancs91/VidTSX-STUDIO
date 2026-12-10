// App test for a command's one approval (T37, D9). Throwaway folders hold a
// tiny script I wrote (it writes out/<name>.txt and exits). Through the door:
// a new command waits as "needs approval" and does not run; Approve in the
// app-wide prompt runs it and stores it; the exact same command runs without
// asking and other arguments ask again (T128/T129: an approval binds the whole
// command); the same script in another folder asks again (and
// "Don't run" on its Queue row fails it with "not approved"); inline code
// asks again unless exactly the same; with the window hidden a notification
// is raised and its click shows the window with that ask; Settings lists the
// approval and Remove makes the next submit ask again; the door has no
// approve call. Starts the BUILT app on its own throwaway profile.
import { test, expect, type ElectronApplication } from '@playwright/test';
import { existsSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, openQueue, row } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';
import { untilPainting } from './helpers/window-paint';

const SCRIPT = `import fs from 'node:fs';
const [name = 'none'] = process.argv.slice(2);
fs.mkdirSync('out', { recursive: true });
fs.writeFileSync('out/' + name + '.txt', JSON.stringify(process.argv.slice(2)));
console.log('wrote ' + name);
`;

interface Job { id: string; state: string; error?: string; waitReason?: string; note?: string }

async function windowShown(app: ElectronApplication): Promise<boolean> {
  return app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows().some((w) => w.isVisible() && w.webContents.getURL().includes('index.html')));
}

test('a new command is approved once in the app', async () => {
  test.setTimeout(240_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-own-approval-'));
  const proj = join(profile, 'proj');
  const other = join(profile, 'other');
  for (const dir of [proj, other]) {
    mkdirSync(dir);
    writeFileSync(join(dir, 'job.mjs'), SCRIPT);
  }
  const node = process.execPath;
  const app = await launch(profile, { VIDTSX_E2E_TRAY: '1' });
  try {
    const page = await mainWindow(app);
    const port = await testPort();
    const token = await openDoor(page, port);
    const submit = async (folder: string, command: string): Promise<Job> => {
      const res = await doorCall(port, '/v1/commands', { token, body: { folder, command } });
      expect(res.status).toBe(202);
      return res.json<{ job: Job }>().job;
    };
    const status = async (id: string) => (await doorCall(port, `/v1/renders/${id}`, { token })).json<{ job: Job }>().job;
    const settle = async (id: string): Promise<Job> => {
      let last = await status(id);
      await expect.poll(async () => (last = await status(id)).state, { timeout: 60_000, intervals: [500] }).toMatch(/done|error|cancelled/);
      return last;
    };
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true, folders: [proj, other] })).success).toBe(true);

    // 1. New: it waits for approval, does not run, and the door cannot approve it.
    const first = await submit(proj, `"${node}" job.mjs A`);
    expect(first).toMatchObject({ state: 'queued', waitReason: 'approval' });
    await page.waitForTimeout(1500);
    expect((await status(first.id)).state).toBe('queued');
    expect(existsSync(join(proj, 'out', 'A.txt'))).toBe(false);
    for (const path of [`/v1/renders/${first.id}/approve`, `/v1/commands/${first.id}/approve`, '/v1/approvals']) {
      expect((await doorCall(port, path, { token, method: 'POST', body: {} })).status).toBe(404);
    }
    // Start now is not offered and is refused in main.
    expect((await callApi<{ success: boolean }>(page, 'renderQueueStartNow', { id: first.id })).success).toBe(false);

    // 2. Yes in the app-wide prompt: it runs and is stored.
    const prompt = page.locator(`[data-command-ask="${first.id}"]`).filter({ visible: true });
    await expect(prompt).toContainText(`job.mjs A`);
    // "Later" tucks it away (the Queue row still asks); the next ask shows the prompt again.
    await prompt.locator('[data-command-later]').click();
    await expect(prompt).toBeHidden();
    const tucked = await submit(proj, `"${node}" job.mjs T`);
    await expect(prompt).toBeVisible();
    await expect(prompt).toContainText('1 of 2');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: tucked.id })).success).toBe(true);
    await expect(prompt).not.toContainText('of 2');
    await prompt.locator('[data-command-approve]').click();
    expect((await settle(first.id)).state).toBe('done');
    expect(existsSync(join(proj, 'out', 'A.txt'))).toBe(true);
    const state = await callApi<{ state: { approvals: { folder: string; approvals: { id: string; command: string; exact: boolean }[] }[] } }>(page, 'ownCommandsGet');
    expect(state.state.approvals).toEqual([{ folder: realpathSync(proj), approvals: [expect.objectContaining({ command: 'node job.mjs A', exact: true })] }]);

    // 3. The exact same command runs without asking; other arguments ask again.
    const second = await submit(proj, `"${node}" job.mjs A`);
    expect(second.waitReason).not.toBe('approval');
    expect((await settle(second.id)).state).toBe('done');
    const otherArgs = await submit(proj, `"${node}" job.mjs B --scale=2`);
    expect(otherArgs.waitReason).toBe('approval');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: otherArgs.id })).success).toBe(true);
    // A command that loads code from outside its folder is refused outright.
    const outsideConfig = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${node}" -r "${join(other, 'job.mjs')}" job.mjs A` } });
    expect(outsideConfig.status).toBe(400);
    expect(outsideConfig.json<{ error: string }>().error).toMatch(/outside the command's folder/);

    // 4. The same script in another folder asks again; "Don't run" on its row fails it.
    const elsewhere = await submit(other, `"${node}" job.mjs A`);
    expect(elsewhere.waitReason).toBe('approval');
    await openQueue(page);
    await row(page, elsewhere.id).locator('[data-queue-deny]').click();
    const refused = await settle(elsewhere.id);
    expect(refused.state).toBe('error');
    expect(refused.error).toMatch(/not approved/);
    expect(existsSync(join(other, 'out'))).toBe(false);

    // 5. Inline code: asks; after a yes only the exact same line runs without asking.
    const code = (n: number) => `"${node}" -e "require('fs').writeFileSync('inline${n}.txt','1')"`;
    const inline = await submit(proj, code(1));
    expect(inline.waitReason).toBe('approval');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsApprove', { id: inline.id })).success).toBe(true);
    expect((await settle(inline.id)).state).toBe('done');
    const again = await submit(proj, code(1));
    expect(again.waitReason).not.toBe('approval');
    await settle(again.id);
    const changed = await submit(proj, code(2));
    expect(changed.waitReason).toBe('approval');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: changed.id })).success).toBe(true);

    // 6. Window hidden (closed to the tray): a notification, whose click shows the window with the ask.
    await app.evaluate(({ BrowserWindow }) => {
      for (const w of BrowserWindow.getAllWindows()) if (w.webContents.getURL().includes('index.html')) w.hide();
    });
    expect(await windowShown(app)).toBe(false);
    writeFileSync(join(proj, 'job2.mjs'), SCRIPT);
    const hidden = await submit(proj, `"${node}" job2.mjs H`);
    await expect.poll(() => app.evaluate(() => (globalThis as unknown as { __vidtsxApprovalNotices?: { shown: string[] } }).__vidtsxApprovalNotices?.shown ?? []), { timeout: 15_000 }).toContain(hidden.id);
    await app.evaluate((_e, id) => (globalThis as unknown as { __vidtsxApprovalNotices: { click(id: string): void } }).__vidtsxApprovalNotices.click(id), hidden.id);
    await expect.poll(() => windowShown(app), { timeout: 10_000 }).toBe(true);
    const shownAsk = page.locator(`[data-command-ask="${hidden.id}"]`).filter({ visible: true });
    await expect(shownAsk).toBeVisible();
    await expect(shownAsk.locator('[data-command-approve]')).toBeFocused();
    await page.keyboard.press('Enter');
    expect((await settle(hidden.id)).state).toBe('done');
    // The test (not a real notification click) shows the window, so Windows may keep it behind others, unpainted.
    await untilPainting(app, page);

    // 7. Settings lists the approvals by folder; Remove makes the next submit ask again.
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const ready = page.locator('[data-own-commands="ready"]').filter({ visible: true });
    await expect(ready.locator('[data-own-commands-approvals]')).toContainText('node job.mjs A');
    await ready.getByRole('button', { name: 'Remove approval of node job.mjs A' }).click();
    await expect(ready.locator('[data-own-commands-approvals]')).not.toContainText('node job.mjs A');
    await page.keyboard.press('Escape');
    const asksAgain = await submit(proj, `"${node}" job.mjs A`);
    expect(asksAgain.waitReason).toBe('approval');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: asksAgain.id })).success).toBe(true);
    expect(existsSync(join(proj, 'out', 'A.txt'))).toBe(true); // from step 2, not from this ask

    // 8. The prompt's error state: a failed read says so plainly, and Try again recovers.
    await app.evaluate(({ ipcMain }) => {
      const handlers = (ipcMain as unknown as { _invokeHandlers: Map<string, unknown> })._invokeHandlers;
      (globalThis as Record<string, unknown>).__asksOrig = handlers.get('own-commands:asks');
      ipcMain.removeHandler('own-commands:asks');
      ipcMain.handle('own-commands:asks', () => ({ success: false, error: 'held' }));
    });
    const failing = await submit(proj, `"${node}" job.mjs E`);
    const errorBox = page.locator('[data-command-asks="error"]').filter({ visible: true });
    await expect(errorBox).toHaveAttribute('role', 'alert');
    await expect(errorBox).toContainText('Could not check for commands waiting for your approval.');
    await app.evaluate(({ ipcMain }) => {
      ipcMain.removeHandler('own-commands:asks');
      ipcMain.handle('own-commands:asks', (globalThis as Record<string, unknown>).__asksOrig as never);
    });
    await errorBox.getByRole('button', { name: 'Try again' }).click();
    await expect(page.locator(`[data-command-ask="${failing.id}"]`).filter({ visible: true })).toBeVisible();
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
