// App test for T132: the approval prompt must not switch to another command
// under the user's click. Three asks wait; the user presses Next to read the
// second; an outside caller cancels the first through the door (D10). The
// prompt must keep showing the second ask (not slide the third into its
// place), and when the shown command does change, Approve is not live at once.
// Throwaway folders and a tiny script I wrote; the BUILT app on its own profile.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const SCRIPT = `console.log('ran ' + process.argv.slice(2).join(' '));\n`;

interface Job { id: string; state: string; waitReason?: string }

test('the approval prompt keeps the ask the user is reading', async () => {
  test.fail(); // T132: expected to fail on today's code (the prompt picks the ask by position).
  test.setTimeout(180_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-own-switch-'));
  const proj = join(profile, 'proj');
  mkdirSync(proj);
  writeFileSync(join(proj, 'job.mjs'), SCRIPT);
  const node = process.execPath;
  const app = await launch(profile, {});
  try {
    const page = await mainWindow(app);
    const port = testPort();
    const token = await openDoor(page, port);
    const submit = async (name: string): Promise<Job> => {
      const res = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${node}" job.mjs ${name}` } });
      expect(res.status).toBe(202);
      return res.json<{ job: Job }>().job;
    };
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true, folders: [proj] })).success).toBe(true);

    const first = await submit('FIRST');
    const second = await submit('SECOND');
    const third = await submit('THIRD');
    const prompt = page.locator('section[data-command-ask]').filter({ visible: true });
    await expect(prompt).toContainText('1 of 3');
    await expect(prompt).toContainText('job.mjs FIRST');
    await prompt.getByRole('button', { name: 'Next' }).click();
    await expect(prompt).toContainText('2 of 3');
    await expect(prompt).toHaveAttribute('data-command-ask', second.id);
    await expect(prompt.locator('[data-command-approve]')).toBeEnabled();

    // The outside caller cancels the first ask through the door.
    expect((await doorCall(port, `/v1/renders/${first.id}/cancel`, { token, method: 'POST', body: {} })).status).toBe(200);
    await expect(prompt).toContainText('of 2');
    // Still the second ask, never the third under the user's cursor.
    await expect(prompt).toHaveAttribute('data-command-ask', second.id);
    await expect(prompt.locator('[data-command-ask-line]')).toContainText('job.mjs SECOND');
    await expect(prompt.locator('[data-command-ask-line]')).not.toContainText('THIRD');

    // The second ask goes away (denied on its row elsewhere): the prompt says so and Approve is not live.
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: second.id })).success).toBe(true);
    const gone = page.locator('[data-command-ask-gone]').filter({ visible: true });
    await expect(gone).toBeVisible();
    await expect(gone).toContainText('no longer waiting');
    await expect(prompt.locator('[data-command-approve]')).toBeDisabled();
    // Moving on to the next ask shows it with Approve held for a moment, then live.
    await prompt.getByRole('button', { name: 'Show the next' }).click();
    await expect(prompt).toHaveAttribute('data-command-ask', third.id);
    await expect(prompt.locator('[data-command-approve]')).toBeDisabled();
    await expect(prompt.locator('[data-command-approve]')).toBeEnabled({ timeout: 5_000 });
    await prompt.locator('[data-command-deny]').click();
    await expect(prompt).toBeHidden();
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
