// App test for tags, search and filters on the Studio project screen: tags
// from the card by keyboard, kept on disk without moving the project, a
// refused save put back with a plain message, the filter bar, "No projects
// match", the filters kept around a visit to the editor, and Project Settings.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { callApi, closeApp, killApp, launch, mainWindow } from './helpers/app';
import { seriousViolations } from './helpers/a11y';
import { openProject, openStudio, useOwnStudioRoot } from './helpers/studio-project';

interface Doc {
  id: string;
  updatedAt: string;
  tags?: string[];
}

async function create(page: Page, name: string, width: number, height: number): Promise<string> {
  const res = await callApi<{ success: boolean; error?: string; project?: { id: string } }>(page, 'studioProjectCreate', { name, width, height, fps: 30 });
  expect(res.success, res.error).toBe(true);
  return (res.project as { id: string }).id;
}

test('projects are tagged, searched and filtered on the Studio project screen', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-project-tags-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const file = (id: string) => join(profile, 'studio', 'projects', id, 'project.json');
    const read = (id: string) => JSON.parse(readFileSync(file(id), 'utf8')) as Doc;
    const wide = await create(page, 'Race condition', 1920, 1080);
    const tall = await create(page, 'Race short', 1080, 1920);
    const other = await create(page, 'Interview', 1920, 1080);
    // `wide` names a brand the library does not have.
    const doc = JSON.parse(readFileSync(file(wide), 'utf8')) as { settings: Record<string, unknown> };
    doc.settings.brandId = 'lost-brand';
    writeFileSync(file(wide), JSON.stringify(doc));

    await openStudio(page);
    const card = (id: string) => page.locator(`[data-project-card="${id}"]`).filter({ visible: true });
    const cards = page.locator('[data-project-card]').filter({ visible: true });
    const popover = page.locator('[data-project-tags-popover]');
    await expect(cards).toHaveCount(3);
    const order = () => cards.evaluateAll((els) => els.map((el) => el.getAttribute('data-project-card')));
    const before = await order();

    // Tag the oldest project by keyboard alone.
    const updatedAt = read(wide).updatedAt;
    await card(wide).locator('[data-edit-tags]').focus();
    await page.keyboard.press('Enter');
    await expect(popover.getByLabel('Tags', { exact: true })).toBeFocused();
    await page.keyboard.type('Client A,promo');
    await page.keyboard.press('Enter');
    await page.keyboard.type('mistake');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Backspace');
    expect(await seriousViolations(page, '[data-project-tags-popover]')).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(popover).toHaveCount(0);
    await expect(card(wide).locator('[data-edit-tags]')).toBeFocused();
    await expect(card(wide).locator('[data-card-tags]')).toContainText('promo');
    await expect.poll(() => read(wide).tags).toEqual(['Client A', 'promo']);
    expect(read(wide).updatedAt).toBe(updatedAt);
    await page.reload();
    await openStudio(page);
    await expect(card(wide).locator('[data-card-tags]')).toContainText('Client A');
    expect(await order()).toEqual(before);

    // A suggested tag by mouse; a press outside keeps what was typed.
    await card(tall).hover();
    await card(tall).locator('[data-edit-tags]').click();
    await popover.getByRole('button', { name: 'Add tag promo' }).click();
    await popover.getByLabel('Tags', { exact: true }).fill('vertical');
    await page.locator('[data-project-filters]').click({ position: { x: 2, y: 2 } });
    await expect(popover).toHaveCount(0);
    await expect.poll(() => read(tall).tags).toEqual(['promo', 'vertical']);

    // The bar: search, tags, brand, format, together and down to nothing.
    const search = page.getByRole('searchbox', { name: 'Search projects' });
    expect(await seriousViolations(page, '[data-project-filters]')).toEqual([]);
    await search.fill('race');
    await expect(cards).toHaveCount(2);
    await page.locator('[data-tag-filter]').click();
    const tags = page.getByRole('dialog', { name: 'Filter by tag' });
    expect(await seriousViolations(page, '[data-project-filters]')).toEqual([]);
    await tags.getByRole('checkbox', { name: /promo/ }).check();
    await expect(cards).toHaveCount(2);
    await tags.getByRole('checkbox', { name: /Client A/ }).check();
    await expect(cards).toHaveCount(1);
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Clear filters' }).click();
    await expect(cards).toHaveCount(3);
    await page.getByRole('combobox', { name: 'Brand' }).selectOption({ label: 'lost-brand' });
    await expect(cards).toHaveCount(1);
    await page.getByRole('combobox', { name: 'Format' }).selectOption({ label: 'Portrait' });
    await expect(page.getByText('No projects match')).toBeVisible();
    await page.locator('[data-no-match]').getByRole('button', { name: 'Clear filters' }).click();
    await expect(cards).toHaveCount(3);
    await page.getByRole('combobox', { name: 'Sort by' }).selectOption({ label: 'Name' });
    expect(await order()).toEqual([other, wide, tall]);

    // A refused save: the old tags come back, with a plain message.
    const good = readFileSync(file(other), 'utf8');
    writeFileSync(file(other), '{ broken');
    await card(other).hover();
    await card(other).locator('[data-edit-tags]').click();
    await page.keyboard.type('lost');
    await page.keyboard.press('Enter');
    await expect(page.getByText('The tags could not be saved. Try again.')).toBeVisible();
    await expect(card(other).locator('[data-card-tags]')).toHaveCount(0);
    expect(readFileSync(file(other), 'utf8')).toBe('{ broken');
    writeFileSync(file(other), good);
    await page.keyboard.press('Escape');

    // The filters outlive a visit to the editor, where Settings edits the tags too.
    await search.fill('vertical');
    await openProject(page, tall);
    await page.locator('[data-project-settings-toggle]').filter({ visible: true }).click();
    const settings = page.locator('[data-project-settings]');
    await settings.getByRole('button', { name: 'Add tag Client A' }).click();
    await expect.poll(() => read(tall).tags).toEqual(['promo', 'vertical', 'Client A']);
    await page.keyboard.press('Escape');
    await page.getByTitle('Back to projects').filter({ visible: true }).click();
    await expect(search).toHaveValue('vertical');
    await expect(cards).toHaveCount(1);
    await expect(card(tall).locator('[data-card-tags]')).toContainText('Client A');
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
