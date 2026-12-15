// App test for marking Studio projects done and hiding done projects (1.6.2 Item 6):
// keyboard toggle on card, Done chip, Hide done persisted across reload,
// Clear filters brings them back, and Project Settings Done switch.
import { test, expect } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { closeApp, killApp, launch, mainWindow } from './helpers/app';
import { seriousViolations } from './helpers/a11y';
import { openProject, openStudio, useOwnStudioRoot } from './helpers/studio-project';

test('mark a project done by keyboard, hide done across reload, clear filters, and toggle in settings', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-project-done-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const created = await page.evaluate(async () => {
      const a = await window.api.studioProjectCreate({ name: 'Alpha Video', width: 1920, height: 1080, fps: 30 });
      const b = await window.api.studioProjectCreate({ name: 'Beta Video', width: 1920, height: 1080, fps: 30 });
      return { a: a.project!.id, b: b.project!.id };
    });

    await openStudio(page);
    const cardA = page.locator(`[data-project-card="${created.a}"]`).filter({ visible: true });
    const cardB = page.locator(`[data-project-card="${created.b}"]`).filter({ visible: true });
    await expect(cardA).toBeVisible();
    await expect(cardB).toBeVisible();

    // Mark Alpha Video done via keyboard (focus button + Enter).
    const doneBtnA = cardA.locator(`[data-toggle-done="${created.a}"]`);
    await doneBtnA.focus();
    await page.keyboard.press('Enter');
    await expect(cardA.locator('[data-done-chip]')).toBeVisible();
    expect(await seriousViolations(page, '[data-project-filters]')).toEqual([]);
    expect(await seriousViolations(page, `[data-project-card="${created.a}"] [data-done-chip]`)).toEqual([]);
    expect(await seriousViolations(page, `[data-project-card="${created.a}"] [data-toggle-done]`)).toEqual([]);

    // Turn on Hide done: Alpha disappears, Beta stays.
    const hideDone = page.locator('[data-hide-done]').filter({ visible: true });
    await hideDone.click();
    await expect(hideDone).toHaveAttribute('aria-checked', 'true');
    await expect(cardA).toHaveCount(0);
    await expect(cardB).toBeVisible();

    // Reload: Hide done is remembered across restarts.
    await page.reload();
    await openStudio(page);
    await expect(page.locator('[data-hide-done]').filter({ visible: true })).toHaveAttribute('aria-checked', 'true');
    await expect(page.locator(`[data-project-card="${created.a}"]`).filter({ visible: true })).toHaveCount(0);
    await expect(page.locator(`[data-project-card="${created.b}"]`).filter({ visible: true })).toBeVisible();

    // Clear filters brings Alpha back and turns Hide done off.
    await page.getByRole('button', { name: 'Clear filters' }).filter({ visible: true }).click();
    await expect(page.locator(`[data-project-card="${created.a}"]`).filter({ visible: true })).toBeVisible();

    // Open Alpha, unmark done from Project Settings, return to Studio: Done chip is gone.
    await openProject(page, created.a);
    await page.locator('[data-project-settings-toggle]').filter({ visible: true }).click();
    const settingsSwitch = page.locator('[data-project-done-toggle]').filter({ visible: true });
    await expect(settingsSwitch).toHaveAttribute('aria-checked', 'true');
    await settingsSwitch.click();
    await expect(settingsSwitch).toHaveAttribute('aria-checked', 'false');
    await page.keyboard.press('Escape');
    const projectFile = join(profile, 'studio', 'projects', created.a, 'project.json');
    await expect
      .poll(() => 'doneAt' in (JSON.parse(readFileSync(projectFile, 'utf-8')) as Record<string, unknown>), { timeout: 5_000 })
      .toBe(false);
    await page.getByRole('button', { name: /back/i }).filter({ visible: true }).first().click();
    await expect(page.locator(`[data-project-card="${created.a}"]`).filter({ visible: true })).toBeVisible();
    await expect(page.locator(`[data-project-card="${created.a}"] [data-done-chip]`)).toHaveCount(0);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
