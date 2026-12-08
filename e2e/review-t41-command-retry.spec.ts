// Review T41 (worker 55), finding T138: Retry on a command job that was
// refused (No, or the 24-hour timeout) puts it back to waiting, but it fails
// at once with "This command is not approved for this folder." and no ask
// appears, so Retry can never lead to the approval (D9) it needs. Expected:
// the retried job waits for the user's answer again, as a new submit would.
// Starts the BUILT app on its own throwaway profile.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

test('T138: Retry on a refused command asks for approval again', async () => {
  test.setTimeout(120_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-t138-'));
  const proj = join(profile, 'proj');
  mkdirSync(proj, { recursive: true });
  writeFileSync(join(proj, 'quick.mjs'), "console.log('Rendered 100%');\n");
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    const port = await testPort();
    const token = await openDoor(page, port);
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsSet', { enabled: true, folders: [proj] })).success).toBe(true);
    const sent = await doorCall(port, '/v1/commands', { token, body: { folder: proj, command: `"${process.execPath}" quick.mjs` } });
    expect(sent.status).toBe(202);
    const id = sent.json<{ job: { id: string } }>().job.id;
    expect((await callApi<{ success: boolean }>(page, 'ownCommandsDeny', { id })).success).toBe(true);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === id)?.status, { timeout: 10_000 }).toBe('error');

    expect((await callApi<{ success: boolean }>(page, 'renderQueueRetry', { id })).success).toBe(true);
    // The retried job must wait for an answer, not fail with "not approved".
    await expect
      .poll(async () => (await callApi<{ asks?: { jobId: string }[] }>(page, 'ownCommandsAsks')).asks?.some((a) => a.jobId === id), { timeout: 10_000 })
      .toBe(true);
    const job = (await listJobs(page)).find((j) => j.id === id) as { status: string; waitReason?: string } | undefined;
    expect(job).toMatchObject({ status: 'queued', waitReason: 'approval' });
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
