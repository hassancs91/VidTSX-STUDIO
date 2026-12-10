// App test for submitting TSX source through the door (T30): curl sends one
// self-contained composition (no file on the box), the job renders, ffprobe
// plays the result back, bad source is refused in plain words, and clearing
// the finished row removes the stored source. Starts the BUILT app on its own
// throwaway profile.
import { test, expect } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';

const SOURCE = `import React from 'react';
import { AbsoluteFill, interpolate, useCurrentFrame } from 'remotion';
export const compositionConfig = { id: 'inline-shot', width: 320, height: 180, fps: 30, durationInFrames: 45 };
const Shot: React.FC<{ title?: string }> = ({ title }) => {
  const x = interpolate(useCurrentFrame(), [0, 44], [0, 280]);
  return (
    <AbsoluteFill style={{ backgroundColor: '#214' }}>
      <div style={{ position: 'absolute', left: x, top: 70, width: 40, height: 40, background: '#3c9' }} />
      <div style={{ color: 'white', position: 'absolute', bottom: 10 }}>{title}</div>
    </AbsoluteFill>
  );
};
export default Shot;
`;
const FFPROBE = join(process.cwd(), 'node_modules', '@remotion', 'compositor-win32-x64-msvc', 'ffprobe.exe');

interface Job { id: string; state: string; outputFile: string; error?: string }

/** One POST with curl, the way a script on another machine would send it. */
function curlSubmit(port: number, token: string, bodyFile: string): { status: number; body: Record<string, unknown> } {
  const out = execFileSync('curl.exe', [
    '-s', '-w', '\\n%{http_code}', '-X', 'POST', `http://127.0.0.1:${port}/v1/renders`,
    '-H', `Authorization: Bearer ${token}`, '-H', 'Content-Type: application/json', '-H', 'X-Caller-Name: e2e-curl',
    '--data-binary', `@${bodyFile}`,
  ], { encoding: 'utf8' });
  const cut = out.lastIndexOf('\n');
  return { status: Number(out.slice(cut + 1)), body: JSON.parse(out.slice(0, cut)) as Record<string, unknown> };
}

test('curl submits TSX source through the door and it renders', async () => {
  test.setTimeout(240_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-source-'));
  const videos = join(profile, 'videos');
  const bodies = join(profile, 'bodies');
  mkdirSync(bodies, { recursive: true });
  const body = (name: string, value: unknown) => {
    const file = join(bodies, `${name}.json`);
    writeFileSync(file, JSON.stringify(value));
    return file;
  };
  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    mkdirSync(videos, { recursive: true });
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const userData = await app.evaluate(({ app: a }) => a.getPath('userData'));
    const sources = join(userData, 'door-sources');
    // The bundler's short-lived _vidtsx_root_* wrapper can sit beside a source
    // that already started rendering (an idle queue starts at once): not a stored source.
    const stored = () => (existsSync(sources) ? readdirSync(sources).filter((f) => !f.startsWith('_vidtsx_root_')) : []);
    const port = await testPort();
    const token = await openDoor(page, port);

    // Bad source is refused in plain words, naming the import or the compiler's first error.
    const relative = curlSubmit(port, token, body('rel', { source: `import { Box } from './box';\n${SOURCE}` }));
    expect(relative.status).toBe(400);
    expect(relative.body).toMatchObject({ field: 'source' });
    expect(String(relative.body.error)).toContain('"./box"');
    const unshipped = curlSubmit(port, token, body('pkg', { source: `import gsap from 'gsap';\n${SOURCE}` }));
    expect(String(unshipped.body.error)).toContain('"gsap"');
    const broken = curlSubmit(port, token, body('broken', { source: `${SOURCE}\nconst x = ;\n` }));
    expect(broken.status).toBe(400);
    expect(String(broken.body.error)).toMatch(/^The source does not compile: .+\(line \d+, column \d+\)$/);
    expect(stored()).toEqual([]);

    // Good source, with a caller name that tries to climb out of the folder.
    const sent = curlSubmit(port, token, body('good', { source: SOURCE, sourceName: '../../escape', props: { title: 'Inline' } }));
    expect(sent.status).toBe(202);
    const job = (sent.body.job as Job);
    expect(stored()).toHaveLength(1);
    expect(stored()[0]).toMatch(/^escape-[0-9a-f-]{36}\.tsx$/);

    let last: Job = job;
    await expect
      .poll(async () => {
        last = (await doorCall(port, `/v1/renders/${job.id}`, { token })).json<{ job: Job }>().job;
        return last.state;
      }, { timeout: 180_000, intervals: [1000] })
      .toMatch(/done|error|cancelled/);
    expect(last.error).toBeUndefined();
    expect(last.state).toBe('done');

    // Play it back: a video stream of 45 frames at 320x180.
    const out = join(videos, 'outside', last.outputFile);
    const probe = JSON.parse(execFileSync(FFPROBE, ['-v', 'error', '-count_frames', '-select_streams', 'v:0',
      '-show_entries', 'stream=width,height,nb_read_frames', '-of', 'json', out], { encoding: 'utf8' })) as { streams: Array<{ width: number; height: number; nb_read_frames: string }> };
    expect(probe.streams[0]).toMatchObject({ width: 320, height: 180, nb_read_frames: '45' });

    // Clearing the finished row removes the stored source; the video stays.
    expect((await callApi<{ success: boolean }>(page, 'renderQueueClearFinished')).success).toBe(true);
    await expect.poll(() => stored(), { timeout: 10_000 }).toEqual([]);
    expect(existsSync(out)).toBe(true);
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
