// A Studio project for app tests that work in the editor: its own Studio root
// inside the throwaway profile, with one picture and one tone on the timeline.
import { expect, type Page } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { callApi } from './app';
import { solidPng, toneWav } from './probe-media';

interface Project {
  id: string;
  assets: Array<{ id: string; kind: string }>;
  timeline: { tracks: Array<{ id: string; kind: string; clips: unknown[] }> };
}

/** The user's own projects are never listed or touched. */
export async function useOwnStudioRoot(page: Page, profile: string): Promise<void> {
  const res = await callApi<{ success: boolean; error?: string }>(page, 'studioRootSet', { root: join(profile, 'studio') });
  expect(res.success, res.error).toBe(true);
}

/** Creates the project on disk and returns its id. `tone` defaults to a one-second beep. */
export async function seedProject(page: Page, profile: string, name: string, seconds = 10, tone: Buffer = toneWav()): Promise<string> {
  const created = await callApi<{ success: boolean; error?: string; project?: Project }>(page, 'studioProjectCreate', {
    name, width: 640, height: 360, fps: 30,
  });
  expect(created.success, created.error).toBe(true);
  const project = created.project as Project;
  const media = join(profile, 'media');
  mkdirSync(media, { recursive: true });
  writeFileSync(join(media, 'green.png'), solidPng(64, [10, 90, 40]));
  writeFileSync(join(media, 'tone.wav'), tone);
  const imported = await callApi<{ success: boolean; error?: string; assets?: Project['assets'] }>(page, 'studioMediaImport', {
    projectId: project.id, filePaths: [join(media, 'green.png'), join(media, 'tone.wav')],
  });
  expect(imported.success, imported.error).toBe(true);
  const assets = imported.assets ?? [];
  const image = assets.find((a) => a.kind === 'image');
  const audio = assets.find((a) => a.kind === 'audio');
  const toneSeconds = (tone.length - 44) / (44100 * 2);
  const tracks = project.timeline.tracks.map((t) => ({
    ...t,
    clips: t.kind === 'video'
      ? [{ id: 'picture', kind: 'image', assetId: image?.id, timelineStart: 0, duration: seconds, sourceIn: 0 }]
      : [{ id: 'tone', kind: 'audio', assetId: audio?.id, timelineStart: 0, duration: Math.min(seconds, toneSeconds), sourceIn: 0 }],
  }));
  const saved = await callApi<{ success: boolean; error?: string }>(page, 'studioProjectSave', {
    project: { ...project, assets, timeline: { ...project.timeline, tracks } },
  });
  expect(saved.success, saved.error).toBe(true);
  return project.id;
}

/** Open the Studio screen, then the project from its card. */
export async function openProject(page: Page, id: string): Promise<void> {
  await openStudio(page);
  await page.locator(`[data-project-card="${id}"]`).filter({ visible: true }).click();
  await expect(page.getByRole('button', { name: 'Play (Space)' }).filter({ visible: true })).toBeVisible({ timeout: 60_000 });
}

export async function openStudio(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Studio', exact: true }).filter({ visible: true }).first().click();
}
