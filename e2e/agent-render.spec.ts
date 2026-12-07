// App test for agent renders in the main-process queue (T10). Starts the BUILT
// app on its own throwaway profile, gives a Motion Post session a composition,
// and sends it to the queue through the same path the render tool takes
// (`agentArtifactAction` "send-to-queue" -> `completeJobRequest`). No model is
// called: the session runs on the Local provider with no model loaded, and the
// Claude CLI gets an empty config folder, so the job note the chat receives
// fails fast instead of reaching a paid service.
//
// Checks: a double click makes one job; reloading the window mid-render changes
// nothing; the video is filed in the library with the session's brand tag and
// the chat (run events + the session replay) shows it; a cancelled render marks
// its job artifact cancelled with a reason; reopening after a restart files
// nothing twice.
import { test, expect, type Page } from '@playwright/test';
import { mkdtempSync, mkdirSync, readdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi, listJobs } from './helpers/app';

const AGENT = 'vidtsx/motion-post';

const TSX = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'agent-test', width: 640, height: 360, fps: 30, durationInFrames: 900 };
const Shot: React.FC = () => {
  const frame = useCurrentFrame();
  const x = interpolate(frame, [0, 899], [0, 600]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#204' }}>
      <div style={{ position: 'absolute', left: x, top: 150, width: 40, height: 40, background: '#e8a33d' }} />
    </AbsoluteFill>
  );
};
export default Shot;
`;

interface Artifact {
  id: string;
  kind: string;
  payload: Record<string, unknown>;
}

/** Keys and logins a fresh profile must never borrow from the machine. */
const NO_MODEL_ENV = (profile: string): Record<string, string> => {
  const empty = join(profile, 'no-claude-config');
  mkdirSync(empty, { recursive: true });
  return {
    CLAUDE_CONFIG_DIR: empty,
    ANTHROPIC_API_KEY: '',
    CLAUDE_CODE_OAUTH_TOKEN: '',
    OPENAI_API_KEY: '',
    OPENROUTER_API_KEY: '',
    GEMINI_API_KEY: '',
  };
};

function sessionDirOf(profile: string, sessionId: string): string {
  const root = join(profile, 'agent-sessions');
  for (const agentDir of readdirSync(root)) {
    const dir = join(root, agentDir, sessionId);
    if (existsSync(dir)) return dir;
  }
  throw new Error('The session folder was not found');
}

/** Give the session one composition, as `generate_composition` would leave it. */
function seedComposition(sessionDir: string): void {
  mkdirSync(join(sessionDir, 'work', 'compositions'), { recursive: true });
  writeFileSync(join(sessionDir, 'work', 'compositions', 'agent-test.tsx'), TSX, 'utf8');
  const composition = {
    id: 'composition-1',
    kind: 'composition',
    title: 'Agent Test',
    createdAt: new Date().toISOString(),
    producer: { tool: 'generate_composition', callId: 'seed' },
    version: 1,
    payload: {
      relPath: 'compositions/agent-test.tsx',
      config: { id: 'agent-test', width: 640, height: 360, fps: 30, durationInFrames: 900 },
    },
  };
  writeFileSync(
    join(sessionDir, 'artifacts.json'),
    JSON.stringify({ version: 1, updatedAt: new Date().toISOString(), artifacts: [composition] }),
    'utf8',
  );
}

async function loadSession(page: Page, sessionId: string): Promise<Artifact[]> {
  const res = await callApi<{ success: boolean; artifacts?: Artifact[]; error?: string }>(page, 'agentSessionLoad', { agentId: AGENT, sessionId });
  expect(res.success, res.error).toBe(true);
  return res.artifacts ?? [];
}

async function sendToQueue(page: Page, sessionId: string): Promise<void> {
  const res = await callApi<{ success: boolean; error?: string }>(page, 'agentArtifactAction', {
    agentId: AGENT,
    sessionId,
    artifactId: 'composition-1',
    action: 'send-to-queue',
  });
  expect(res.success, res.error).toBe(true);
}

/** Collect run events in the page, as the chat does. */
async function recordRunEvents(page: Page): Promise<void> {
  await page.evaluate(() => {
    const w = window as unknown as { __runEvents: unknown[]; api: { onAgentRunEvent: (cb: (e: unknown) => void) => void } };
    w.__runEvents = [];
    w.api.onAgentRunEvent((e) => w.__runEvents.push(e));
  });
}

/** The last status the run events gave one job artifact (polling these reads
 *  nothing from disk, unlike reopening the session). */
async function jobStatusFromEvents(page: Page, artifactId: string): Promise<string | undefined> {
  return page.evaluate((id) => {
    const events = (window as unknown as { __runEvents: Array<{ kind: string; artifact?: { id: string; payload: { status?: string; error?: string } } }> }).__runEvents;
    const last = events.filter((e) => e.kind === 'artifact-updated' && e.artifact?.id === id).at(-1)?.artifact?.payload;
    return last?.status === 'failed' ? `failed: ${String(last.error)}` : last?.status;
  }, artifactId);
}

const jobsOf = (artifacts: Artifact[]) => artifacts.filter((a) => a.kind === 'job');

test('agent renders are submitted and followed by main', async () => {
  test.setTimeout(600_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-agent-render-'));
  const env = NO_MODEL_ENV(profile);
  let app = await launch(profile, env);
  try {
    let page = await mainWindow(app);

    const brand = await callApi<{ success: boolean; brand?: { id: string }; error?: string }>(page, 'libraryBrandSave', {
      input: {
        name: 'Agent Test Brand',
        palette: { primary: '#204060', secondary: '#406080', background: '#000000', text: '#ffffff', accent: '#e8a33d' },
        fonts: { display: 'Inter' },
      },
    });
    expect(brand.success, brand.error).toBe(true);
    const created = await callApi<{ success: boolean; session?: { id: string }; error?: string }>(page, 'agentSessionCreate', {
      agentId: AGENT,
      providerId: 'local',
      brandId: brand.brand?.id,
    });
    expect(created.success, created.error).toBe(true);
    const sessionId = created.session!.id;
    seedComposition(sessionDirOf(profile, sessionId));
    await loadSession(page, sessionId);

    // A double click: two requests at once make one job and one queue row.
    await Promise.all([sendToQueue(page, sessionId), sendToQueue(page, sessionId)]);
    let artifacts = await loadSession(page, sessionId);
    expect(jobsOf(artifacts)).toHaveLength(1);
    const job = jobsOf(artifacts)[0];
    const jobId = job.payload.jobId as string;
    let rows = (await listJobs(page)).filter((j) => j.id === jobId);
    expect(rows).toHaveLength(1);
    expect((rows[0] as unknown as { source?: string }).source).toBe('agent');

    // Reload the window while it renders: main keeps following the job.
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === jobId)?.status, { timeout: 120_000 }).toBe('rendering');
    await page.reload();
    await expect(page.locator('#loading-screen')).toHaveCount(0, { timeout: 60_000 });
    await recordRunEvents(page);
    await expect.poll(async () => (await listJobs(page)).find((j) => j.id === jobId)?.status, { timeout: 300_000 }).toBe('done');

    // Filed in the library with the brand tag, and the chat is told (run events).
    await expect.poll(() => jobStatusFromEvents(page, job.id), { timeout: 30_000 }).toBe('completed');
    artifacts = await loadSession(page, sessionId);
    const done = artifacts.find((a) => a.id === job.id)!;
    const video = artifacts.find((a) => a.id === done.payload.resultArtifactId)!;
    expect(video.kind).toBe('video');
    const relPath = video.payload.relPath as string;
    const index = await callApi<{ success: boolean; root?: string; entries?: Array<{ relPath: string; brandId?: string; origin?: string }> }>(page, 'libraryIndexGet');
    const entry = index.entries?.find((e) => e.relPath === relPath);
    expect(entry?.brandId).toBe(brand.brand?.id);
    expect(existsSync(join(index.root!, relPath))).toBe(true);
    const events = await page.evaluate(() => (window as unknown as { __runEvents: Array<{ kind: string; artifact?: { kind: string } }> }).__runEvents);
    expect(events.some((e) => e.kind === 'artifact' && e.artifact?.kind === 'video')).toBe(true);

    // A cancelled agent render marks its job artifact cancelled with a reason.
    await sendToQueue(page, sessionId);
    artifacts = await loadSession(page, sessionId);
    const second = jobsOf(artifacts).find((a) => a.id !== job.id)!;
    const secondId = second.payload.jobId as string;
    const cancel = await callApi<{ success: boolean; error?: string }>(page, 'renderQueueCancel', { id: secondId });
    expect(cancel.success, cancel.error).toBe(true);
    await expect.poll(() => jobStatusFromEvents(page, second.id), { timeout: 60_000 }).toBe('cancelled');
    const cancelled = (await loadSession(page, sessionId)).find((a) => a.id === second.id)!;
    expect(cancelled.payload.error).toBe('The render was cancelled.');

    // Restart and reopen the session: nothing is filed twice.
    await closeApp(app);
    app = await launch(profile, env);
    page = await mainWindow(app);
    artifacts = await loadSession(page, sessionId);
    expect(artifacts.filter((a) => a.kind === 'video')).toHaveLength(1);
    expect(artifacts.find((a) => a.id === job.id)?.payload.status).toBe('completed');
    rows = (await listJobs(page)).filter((j) => j.id === jobId);
    expect(rows).toHaveLength(1);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
