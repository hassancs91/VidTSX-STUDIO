// Review T40 (worker 53): the M6 screens and the door's output paths, in the
// BUILT app on its own throwaway profile, with a tiny script I wrote in a
// throwaway folder. Each test is a finding, marked as an expected failure
// until its fix task lands (then the mark is removed and the test passes).
//   T133: a door caller reads any existing file in an allowed folder by naming
//         it as the "outputPath" of an already-approved command.
//   T134: when the ask the user is on goes away, keyboard focus on Approve /
//         Don't run drops to the page.
//   T135: the approval prompt's terms ("After a yes ... it fails at ...") and
//         its "1 of 2" count are below 4.5:1 contrast.
//   T136: Next, Next back to an ask read before makes Approve live at once.
import { test, expect, type ElectronApplication, type Page } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, openQueue } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const SCRIPT = `console.log('ran ' + process.argv.slice(2).join(' '));\n`;

interface Ctx { app: ElectronApplication; page: Page; port: number; token: string; proj: string; submit: (name: string, extra?: Record<string, unknown>) => Promise<string> }

async function withAsks(name: string, body: (ctx: Ctx) => Promise<void>): Promise<void> {
  const profile = mkdtempSync(join(tmpdir(), `vidtsx-t40-${name}-`));
  const proj = join(profile, 'proj');
  mkdirSync(proj, { recursive: true });
  writeFileSync(join(proj, 'job.mjs'), SCRIPT);
  const node = process.execPath;
  const app = await launch(profile, {});
  try {
    const page = await mainWindow(app);
    const port = testPort();
    const token = await openDoor(page, port);
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true, folders: [proj] })).success).toBe(true);
    const submit = async (arg: string, extra: Record<string, unknown> = {}): Promise<string> => {
      const res = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${node}" job.mjs ${arg}`, ...extra } });
      expect(res.status).toBe(202);
      return res.json<{ job: { id: string } }>().job.id;
    };
    await body({ app, page, port, token, proj, submit });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
}

test('T133: an approved command re-sent with another file as "outputPath" does not hand that file to the door caller', async () => {
  test.setTimeout(180_000);
  await withAsks('read', async ({ page, port, token, proj, submit }) => {
    writeFileSync(join(proj, 'secret.txt'), 'NOT-FOR-THE-DOOR');
    const first = await submit('FIRST');
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsApprove', { id: first })).success).toBe(true);
    // The very same approved command (no new ask), now naming a file the command never writes.
    const id = await submit('FIRST', { outputPath: 'secret.txt' });
    await expect.poll(async () => (await doorCall(port, `/v1/renders/${id}`, { token })).json<{ job: { state: string } }>().job.state, { timeout: 60_000 }).toMatch(/done|error|cancelled/);
    const file = await doorCall(port, `/v1/renders/${id}/file`, { token });
    expect(file.body.toString('utf8')).not.toContain('NOT-FOR-THE-DOOR');
    expect(file.status).not.toBe(200);
    expect((await doorCall(port, `/v1/renders/${id}`, { token })).json<{ job: { state: string; error?: string } }>().job).toMatchObject({ state: 'error', error: expect.stringContaining('during this run') });
    // The normal case: a command that really writes its declared output still reports and hands it over.
    writeFileSync(join(proj, 'writer.mjs'), `import { writeFileSync } from 'node:fs';
writeFileSync(process.argv[2], 'MADE-BY-THE-COMMAND');
`);
    const ask = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${process.execPath}" writer.mjs made.mp4`, outputPath: 'made.mp4' } });
    expect(ask.status).toBe(202);
    const made = ask.json<{ job: { id: string } }>().job.id;
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsApprove', { id: made })).success).toBe(true);
    await expect.poll(async () => (await doorCall(port, `/v1/renders/${made}`, { token })).json<{ job: { state: string } }>().job.state, { timeout: 60_000 }).toBe('done');
    const got = await doorCall(port, `/v1/renders/${made}/file`, { token });
    expect(got.status).toBe(200);
    expect(got.body.toString('utf8')).toBe('MADE-BY-THE-COMMAND');
  });
});

test('T134: when the shown ask goes away, keyboard focus stays in the approval prompt', async () => {
  test.setTimeout(180_000);
  await withAsks('focus', async ({ page, submit }) => {
    const first = await submit('FIRST');
    await submit('SECOND');
    await openQueue(page);
    const prompt = page.locator('section[data-command-ask]').filter({ visible: true });
    await expect(prompt).toHaveAttribute('data-command-ask', first);
    const approve = prompt.locator('[data-command-approve]');
    await expect(approve).not.toHaveAttribute('aria-disabled', 'true');
    await approve.focus();
    // Answered elsewhere (its Queue row, or the door cancels it).
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id: first })).success).toBe(true);
    await expect(page.locator('[data-command-ask-gone]').filter({ visible: true })).toBeVisible();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => !!document.activeElement?.closest('section[data-command-ask]'))).toBe(true);
    expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-command-show-next'))).toBe(true);
    // A new ask is announced politely, without taking focus.
    const live = page.locator('[data-command-ask-announce]').filter({ hasText: /approval/ });
    await expect(live.first()).toHaveAttribute('aria-live', 'polite');
    await submit('THIRD');
    await expect(live.first()).toHaveText('2 commands need your approval.');
    expect(await page.evaluate(() => document.activeElement?.hasAttribute('data-command-show-next'))).toBe(true);
  });
});

test('T135: every text in the approval prompt has at least 4.5:1 contrast', async () => {
  test.setTimeout(180_000);
  await withAsks('contrast', async ({ page, submit }) => {
    await submit('FIRST');
    await submit('SECOND');
    await openQueue(page);
    const prompt = page.locator('section[data-command-ask]').filter({ visible: true });
    await expect(prompt).toContainText('1 of 2');
    const low = await prompt.evaluate((root) => {
      const parse = (c: string) => (c.match(/[\d.]+/g) ?? []).map(Number);
      const lum = ([r, g, b]: number[]) => {
        const f = (v: number) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const bgOf = (start: Element): number[] => {
        for (let e: Element | null = start; e; e = e.parentElement) {
          const c = parse(getComputedStyle(e).backgroundColor);
          if (c.length >= 3 && (c[3] ?? 1) > 0.9) return c;
        }
        return [0, 0, 0];
      };
      return [...root.querySelectorAll('*')]
        .filter((e) => !(e as HTMLButtonElement).disabled && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent?.trim()))
        .map((e) => {
          const a = lum(parse(getComputedStyle(e).color));
          const b = lum(bgOf(e));
          return { text: e.textContent?.trim().slice(0, 40), ratio: (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) };
        })
        .filter((t) => t.ratio < 4.5);
    });
    expect(low).toEqual([]);
  });
});

test('T136: moving back to an ask read before still holds Approve for a moment', async () => {
  test.fail(); // T136: expected to fail on today's code (the hold remembers only the last ask that became ready).
  test.setTimeout(180_000);
  await withAsks('hold', async ({ page, submit }) => {
    const first = await submit('FIRST');
    await submit('SECOND');
    await openQueue(page);
    const prompt = page.locator('section[data-command-ask]').filter({ visible: true });
    const approve = prompt.locator('[data-command-approve]');
    await expect(prompt).toHaveAttribute('data-command-ask', first);
    await expect(approve).not.toHaveAttribute('aria-disabled', 'true');
    // Two quick Nexts: SECOND, then back to FIRST. The shown command changed twice.
    const next = prompt.getByRole('button', { name: 'Next' });
    await next.click();
    await next.click();
    await expect(prompt).toHaveAttribute('data-command-ask', first);
    expect(await approve.getAttribute('aria-disabled')).toBe('true');
  });
});

test('Settings > Outside access command list: empty approved list shown, nothing wider than its box at 1440x900 and the smallest window', async () => {
  test.setTimeout(180_000);
  await withAsks('settings', async ({ app, page }) => {
    await page.getByTitle('Settings').filter({ visible: true }).first().click();
    const ready = page.locator('[data-own-commands="ready"]').filter({ visible: true });
    await expect(ready).toBeVisible({ timeout: 15_000 });
    await expect(ready.locator('[data-own-commands-approvals-empty]')).toBeVisible();
    for (const [w, h] of [[1440, 900], [800, 600]] as const) {
      await app.evaluate(({ BrowserWindow }, { w, h }) => {
        const win = BrowserWindow.getAllWindows().find((x) => x.webContents.getURL().includes('renderer/index.html')) ?? BrowserWindow.getAllWindows()[0];
        win.unmaximize();
        win.setContentSize(w, h);
      }, { w, h });
      expect(await page.evaluate(() => innerWidth)).toBe(w);
      await page.waitForTimeout(300);
      const wide = await ready.evaluate((el) => [...el.querySelectorAll('*')].filter((e) => e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible' && e.clientWidth > 0).length);
      expect(wide).toBe(0);
    }
  });
});
