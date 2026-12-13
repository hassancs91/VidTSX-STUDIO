// App test for "Feedback in preview": the button hides the notes and drawings
// over the picture and nothing else, drawing brings them back, and a picture
// taken of a drawing keeps its marks.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callApi, closeApp, killApp, launch, mainWindow } from './helpers/app';
import { openProject, seedProject, useOwnStudioRoot } from './helpers/studio-project';

const FORMAT = { fps: 30, width: 640, height: 360 };
const STROKE = { tool: 'box', color: '#ff3b30', w: 0.01, pts: [[0.2, 0.2], [0.8, 0.8]] };

/** How many pixels of the overlay's canvas carry ink. */
const inkPixels = (page: Page) =>
  page.locator('[data-feedback-overlay] canvas').evaluate((el) => {
    const c = el as HTMLCanvasElement;
    if (!c.width || !c.height) return 0;
    const data = c.getContext('2d')?.getImageData(0, 0, c.width, c.height).data ?? new Uint8ClampedArray();
    let n = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] > 0) n++;
    return n;
  });

test('the Studio preview hides feedback on request, and drawing brings it back', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-hide-feedback-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const projectId = await seedProject(page, profile, 'Hide feedback');
    const saved = await callApi<{ success: boolean; error?: string }>(page, 'studioFeedbackSave', {
      projectId, format: FORMAT, item: { time: 0, end: 9, text: 'Move the logo up', drawing: { strokes: [STROKE] } },
    });
    expect(saved.success, saved.error).toBe(true);
    await openProject(page, projectId);

    const overlay = page.locator('[data-feedback-overlay]');
    const toggle = page.locator('[data-feedback-preview]').filter({ visible: true });
    await expect(toggle).toHaveAttribute('aria-label', 'Feedback in preview: on');
    await expect.poll(() => inkPixels(page)).toBeGreaterThan(100);

    // Off: the ink goes, the overlay and the ruler's pin stay.
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-label', 'Feedback in preview: off');
    await expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await expect.poll(() => inkPixels(page)).toBe(0);
    await expect(overlay).toHaveCount(1);
    await expect(page.locator('[data-feedback-pin]').filter({ visible: true })).toHaveCount(1);

    // While playing: no note over the picture until it is turned on again.
    await page.getByRole('button', { name: 'Play (Space)' }).filter({ visible: true }).click();
    await page.waitForTimeout(700);
    await expect(overlay).not.toContainText('Move the logo up');
    await toggle.click();
    await expect(overlay).toContainText('Move the logo up');
    await toggle.click();
    await page.getByRole('button', { name: 'Pause (Space)' }).filter({ visible: true }).click();

    // Drawing while hidden turns it on.
    await page.locator('[data-feedback-draw]').filter({ visible: true }).click();
    await expect(toggle).toHaveAttribute('aria-pressed', 'true');
    const box = await overlay.boundingBox();
    if (!box) throw new Error('The preview has no box');
    await page.mouse.move(box.x + box.width * 0.3, box.y + box.height * 0.3);
    await page.mouse.down();
    await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.6, { steps: 8 });
    await page.mouse.up();
    // Turned off in the middle of the drawing: the ink stays until it is done,
    // and the kept picture has it too.
    await toggle.click();
    await expect.poll(() => inkPixels(page)).toBeGreaterThan(50);
    await page.locator('[data-feedback-done]').filter({ visible: true }).click();
    let image: string | undefined;
    await expect
      .poll(async () => {
        const res = await callApi<{ doc?: { items: Array<{ id: number; image?: string }> } }>(page, 'studioFeedbackLoad', { projectId, format: FORMAT });
        image = res.doc?.items.find((i) => i.id !== 1)?.image;
        return image;
      }, { timeout: 20_000 })
      .toBeTruthy();
    const file = join(profile, 'studio', 'projects', projectId, image as string);
    const red = await app.evaluate(({ nativeImage }, path) => {
      const pixels = nativeImage.createFromPath(path).toBitmap(); // BGRA
      let n = 0;
      for (let i = 0; i < pixels.length; i += 4) if (pixels[i + 2] > 200 && pixels[i + 1] < 110) n++;
      return n;
    }, file);
    expect(red).toBeGreaterThan(50);
    await expect.poll(() => inkPixels(page)).toBe(0);

    // The choice is remembered on this machine.
    expect(await page.evaluate(() => localStorage.getItem('studio.preview.feedback'))).toBe('hidden');
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
