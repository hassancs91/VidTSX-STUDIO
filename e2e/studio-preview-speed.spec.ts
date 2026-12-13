// App test for the Studio preview's speed control: the panel by mouse and by
// keyboard, the shortcuts, the speed kept after a reload, a bad stored value,
// and the sound staying with the picture at 1.15×.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeApp, killApp, launch, mainWindow } from './helpers/app';
import { seriousViolations } from './helpers/a11y';
import { openProject, seedProject, useOwnStudioRoot } from './helpers/studio-project';
import { toneWav } from './helpers/probe-media';

const FPS = 30;
const PANEL = '[data-preview-speed-panel]';

/** The playhead's clock ("00:03.12", frames last) and the playing sound, read together. */
const readClocks = (page: Page) =>
  page.evaluate((fps) => {
    const clock = [...document.querySelectorAll('span')].find((s) => s.offsetParent !== null && /^\d\d:\d\d\.\d\d$/.test(s.textContent ?? ''));
    const [m, s, f] = (clock?.textContent ?? '').split(/[:.]/).map(Number);
    const sound = [...document.querySelectorAll('audio')].find((a) => !a.paused && a.duration > 5);
    return { at: performance.now() / 1000, playhead: m * 60 + s + f / fps, sound: sound?.currentTime ?? null, rate: sound?.playbackRate ?? null, pitchKept: sound?.preservesPitch ?? null };
  }, FPS);

test('the Studio preview speed goes in 0.05 steps and the sound stays in step', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-preview-speed-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const projectId = await seedProject(page, profile, 'Preview speed', 20, toneWav(20));
    await openProject(page, projectId);

    const button = page.locator('[data-preview-speed]').filter({ visible: true });
    const panel = page.locator(PANEL);
    await expect(button).toHaveText('1.00×');

    // Mouse: the quick picks and the two step buttons.
    await button.click();
    await expect(panel).toBeVisible();
    expect(await seriousViolations(page, PANEL)).toEqual([]);
    await panel.getByRole('button', { name: '0.5×' }).click();
    await expect(button).toHaveText('0.5×');
    await panel.getByRole('button', { name: 'Faster' }).click();
    await expect(button).toHaveText('0.75×');
    await panel.getByRole('button', { name: '2×' }).click();
    await panel.getByRole('button', { name: 'Faster' }).click({ force: true });
    await expect(button).toHaveText('2.00×');
    // A click outside closes it.
    await page.mouse.click(5, 5);
    await expect(panel).toHaveCount(0);

    // Keyboard: opens, arrows move the slider, Escape closes and gives the focus back.
    await button.focus();
    await page.keyboard.press('Enter');
    await expect(panel.getByRole('slider', { name: 'Preview speed' })).toBeFocused();
    await page.keyboard.press('Home');
    await expect(button).toHaveText('1.00×');
    await page.keyboard.press('ArrowRight');
    await expect(button).toHaveText('1.05×');
    await page.keyboard.press('Shift+Period');
    await expect(button).toHaveText('1.10×');
    await page.keyboard.press('Escape');
    await expect(panel).toHaveCount(0);
    await expect(button).toBeFocused();

    // The shortcuts without the panel, down to their stop at 1×.
    await page.keyboard.press('Shift+Period');
    await expect(button).toHaveText('1.15×');
    for (let i = 0; i < 5; i++) await page.keyboard.press('Shift+Comma');
    await expect(button).toHaveText('1.00×');
    for (let i = 0; i < 3; i++) await page.keyboard.press('Shift+Period');
    await expect(button).toHaveText('1.15×');

    // The picture's clock runs at 1.15× and the sound is where the picture is.
    await page.getByRole('button', { name: 'Play (Space)' }).filter({ visible: true }).click();
    await expect.poll(async () => (await readClocks(page)).sound ?? 0, { timeout: 15_000 }).toBeGreaterThan(1);
    const first = await readClocks(page);
    let worst = 0;
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(500);
      const now = await readClocks(page);
      worst = Math.max(worst, Math.abs((now.sound ?? -9) - now.playhead));
    }
    const last = await readClocks(page);
    const speed = (last.playhead - first.playhead) / (last.at - first.at);
    console.log(`speed ${speed.toFixed(3)}x, sound at most ${(worst * 1000).toFixed(0)} ms from the picture`);
    expect(last.rate).toBeCloseTo(1.15, 5);
    expect(last.pitchKept).toBe(true);
    expect(speed).toBeGreaterThan(1.1);
    expect(speed).toBeLessThan(1.2);
    expect(worst).toBeLessThan(0.2);

    // Remembered on this machine; a bad stored value means 1×.
    await page.reload();
    await openProject(page, projectId);
    await expect(button).toHaveText('1.15×');
    await page.evaluate(() => localStorage.setItem('studio.preview.speed', 'abc'));
    await page.reload();
    await openProject(page, projectId);
    await expect(button).toHaveText('1.00×');
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
