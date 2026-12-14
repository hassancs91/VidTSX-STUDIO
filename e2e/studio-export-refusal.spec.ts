// App test for the early export warning: a project with one shot that exports
// and one that does not. The refused shot still plays, its card gives the
// reason by keyboard, the Export dialog lists it, and the export says the same.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { seriousViolations } from './helpers/a11y';
import { callApi, closeApp, killApp, launch, mainWindow } from './helpers/app';
import { openProject, seedProject, useOwnStudioRoot } from './helpers/studio-project';

const REASON = 'It uses "three", which export does not support. Ask the assistant for a version without it.';
const CONFIG = { id: 'shot', fps: 30, width: 640, height: 360, durationInFrames: 60 };
const source = (head: string, body: string) =>
  `import React from 'react';\n${head}\nexport const compositionConfig = ${JSON.stringify(CONFIG)};\nexport default function Shot() { return ${body}; }\n`;
const SHOTS = {
  // Shows an import on screen, which is not one.
  good: source("const code = `\nimport fs from 'node:fs'\n`;", '<pre data-shot-good style={{ color: "white" }}>{code}</pre>'),
  bad: source("import { REVISION } from 'three';", '<div data-shot-bad style={{ color: "white" }}>three {REVISION}</div>'),
};

test('a shot that export refuses says so on its card and in the Export dialog, and still plays', async () => {
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-export-refusal-'));
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    await useOwnStudioRoot(page, profile);
    const projectId = await seedProject(page, profile, 'Export refusal');
    const loaded = await callApi<{ project: { timeline: { tracks: Array<{ kind: string }> } } }>(page, 'studioProjectLoad', { id: projectId });
    for (const [id, code] of Object.entries(SHOTS)) {
      const dir = join(profile, 'studio', 'projects', projectId, 'shots', id);
      mkdirSync(dir, { recursive: true });
      writeFileSync(join(dir, 'v1.tsx'), code, 'utf8');
    }
    const project = {
      ...loaded.project,
      shots: Object.keys(SHOTS).map((id) => ({ id, name: `Shot ${id}`, kind: 'cutaway', status: 'ready', activeVersion: 1, config: CONFIG, createdAt: '2026-01-01T00:00:00.000Z' })),
      timeline: {
        ...loaded.project.timeline,
        tracks: loaded.project.timeline.tracks.map((t) => (t.kind !== 'video' ? t : {
          ...t,
          clips: ['bad', 'good'].map((shotId, i) => ({ id: `clip-${shotId}`, kind: 'tsx', tsx: { shotId, mode: 'cutaway' }, timelineStart: i * 2, duration: 2, sourceIn: 0 })),
        })),
      },
    };
    const saved = await callApi<{ success: boolean; error?: string }>(page, 'studioProjectSave', { project });
    expect(saved.success, saved.error).toBe(true);
    await openProject(page, projectId);

    // The refused shot is under the playhead, and it plays.
    await expect(page.locator('[data-shot-bad]').filter({ visible: true }).first()).toContainText(/three \d+/, { timeout: 60_000 });

    // Its card: reached with Tab, opened with Enter.
    await page.getByText('Shots', { exact: true }).filter({ visible: true }).first().click();
    const cards = page.locator('[data-shots-section]').filter({ visible: true });
    const warning = cards.getByRole('button', { name: "Can't export: Shot bad" });
    await expect(warning).toHaveCount(1);
    await expect(cards.locator('[data-shot-export-warning]')).toHaveCount(1);
    await expect(warning).toHaveAccessibleDescription(REASON);
    await cards.locator('[data-generate-shot-toggle]').focus();
    for (let i = 0; i < 12 && !(await warning.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press('Tab');
    await expect(warning).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(warning).toHaveAttribute('aria-expanded', 'true');
    await expect(cards.getByText(REASON)).toBeVisible();
    expect(await seriousViolations(page, '[data-shot-export-warning]')).toEqual([]);
    if (process.env.VIDTSX_E2E_SHOTS_DIR) await page.screenshot({ path: join(process.env.VIDTSX_E2E_SHOTS_DIR, 'refusal-card.png') });

    // The Export dialog lists it, and only it.
    await page.getByRole('button', { name: 'Export', exact: true }).filter({ visible: true }).first().click();
    const list = page.getByRole('region', { name: 'This shot stops the export' });
    await expect(list).toContainText(`Shot bad: ${REASON}`);
    await expect(list).not.toContainText('Shot good');
    expect(await seriousViolations(page, '[data-export-refused]')).toEqual([]);
    if (process.env.VIDTSX_E2E_SHOTS_DIR) await page.screenshot({ path: join(process.env.VIDTSX_E2E_SHOTS_DIR, 'refusal-dialog.png') });

    // The export gives the same answer, and takes the good shot alone.
    const refused = await callApi<{ success: boolean; error?: string }>(page, 'studioExportPrepare', { project });
    expect(refused).toEqual({ success: false, error: `Shot "Shot bad" (v1) cannot be exported. ${REASON}` });
    const good = await callApi<{ success: boolean; error?: string }>(page, 'studioExportPrepare', { project, rangeIn: 2, rangeOut: 4 });
    expect(good.success, good.error).toBe(true);
  } finally {
    await closeApp(app);
    await killApp(app);
    rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
  }
});
