// App test for Studio timeline playhead & sticky ruler (1.6.2 Item 7):
// scrolling a project with many tracks keeps the ruler pinned at the top,
// scrubbing from the ruler and dragging the playhead line both seek,
// clicking empty lane space seeks & clears selection, dragging empty space
// draws the selection box without seeking, and Shift-click does not seek.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeApp, killApp, launch, mainWindow } from './helpers/app';
import { openProject, seedProject, useOwnStudioRoot } from './helpers/studio-project';
import { toneWav } from './helpers/probe-media';

const FPS = 30;

const readPlayheadSeconds = (page: Page) =>
  page.evaluate(
    (fps) =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            const clock = [...document.querySelectorAll('span')].find(
              (s) => s.offsetParent !== null && /^\d\d:\d\d\.\d\d$/.test(s.textContent ?? ''),
            );
            const [m, s, f] = (clock?.textContent ?? '00:00.00').split(/[:.]/).map(Number);
            resolve(m * 60 + s + f / fps);
          });
        });
      }),
    FPS,
  );

test('sticky ruler stays visible after vertical scroll and playhead seeks on drag or empty-space click', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-timeline-playhead-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const projectId = await seedProject(page, profile, 'Many tracks', 20, toneWav(20));
    await openProject(page, projectId);

    // Add enough tracks so the lanes scroll vertically inside the timeline viewport.
    const addTrackBtn = page.getByRole('button', { name: /add track/i }).filter({ visible: true }).first();
    for (let i = 0; i < 6; i++) {
      await addTrackBtn.click();
      await page.getByRole('menuitem', { name: /video/i }).click();
    }

    const ruler = page.locator('[data-timeline-ruler-wrap]').filter({ visible: true });
    await expect(ruler).toBeVisible();

    // Scroll the timeline lanes down and confirm the ruler remains pinned at the scroll container's top.
    const geometry = await page.evaluate(() => {
      const wrap = document.querySelector('[data-timeline-ruler-wrap]') as HTMLElement;
      const scroller = wrap.parentElement!.parentElement as HTMLElement;
      scroller.scrollTop = 180;
      const scrollerRect = scroller.getBoundingClientRect();
      const rulerRect = wrap.getBoundingClientRect();
      return {
        scrollTop: scroller.scrollTop,
        deltaTop: Math.abs(rulerRect.top - scrollerRect.top),
        rulerHeight: rulerRect.height,
      };
    });
    expect(geometry.scrollTop).toBeGreaterThan(50);
    expect(geometry.deltaTop).toBeLessThanOrEqual(2);
    expect(geometry.rulerHeight).toBeGreaterThan(15);

    // Scrub on the sticky ruler while scrolled down: playhead moves forward.
    const rulerBox = await ruler.boundingBox();
    expect(rulerBox).not.toBeNull();
    await page.mouse.move(rulerBox!.x + 40, rulerBox!.y + rulerBox!.height / 2);
    await page.mouse.down();
    await page.mouse.move(rulerBox!.x + 240, rulerBox!.y + rulerBox!.height / 2, { steps: 6 });
    await page.mouse.up();
    const afterRulerScrub = await readPlayheadSeconds(page);
    expect(afterRulerScrub).toBeGreaterThan(1);

    // Drag the playhead grab strip below the ruler to move the playhead further.
    const grab = page.locator('[data-playhead-grab]').filter({ visible: true });
    const grabBox = await grab.boundingBox();
    expect(grabBox).not.toBeNull();
    const grabY = rulerBox!.y + rulerBox!.height + 40;
    await page.mouse.move(grabBox!.x + grabBox!.width / 2, grabY);
    await page.mouse.down();
    await page.mouse.move(grabBox!.x + grabBox!.width / 2 + 120, grabY, { steps: 6 });
    await page.mouse.up();
    const afterLineDrag = await readPlayheadSeconds(page);
    expect(afterLineDrag).toBeGreaterThan(afterRulerScrub + 0.5);

    // Plain click on empty lane space moves the playhead there.
    await page.mouse.click(rulerBox!.x + 80, grabY);
    const afterEmptyClick = await readPlayheadSeconds(page);
    expect(afterEmptyClick).toBeLessThan(afterLineDrag - 0.5);

    // Shift-click on empty lane space does NOT move the playhead.
    await page.keyboard.down('Shift');
    await page.mouse.click(rulerBox!.x + 300, grabY);
    await page.keyboard.up('Shift');
    const afterShiftClick = await readPlayheadSeconds(page);
    expect(Math.abs(afterShiftClick - afterEmptyClick)).toBeLessThan(0.1);

    // Dragging on empty space draws marquee and does NOT move the playhead.
    await page.mouse.move(rulerBox!.x + 300, grabY);
    await page.mouse.down();
    await page.mouse.move(rulerBox!.x + 420, grabY + 30, { steps: 4 });
    await page.mouse.up();
    const afterMarquee = await readPlayheadSeconds(page);
    expect(Math.abs(afterMarquee - afterEmptyClick)).toBeLessThan(0.1);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
