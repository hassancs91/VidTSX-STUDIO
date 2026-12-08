// App test for T127: TSX source sent through the door may load only its own
// files. A throwaway magenta PNG (and a tone WAV) outside every allowed folder
// is reached four ways: staticFile('<absolute path>'), the bundle server's
// `/asset?path=` route, a `file://` URL, and fetch() of the route; every one
// must end the render with a plain message naming the file, and a clean
// source (its picture inline as a data: URL) still renders. Starts the BUILT
// app on its own throwaway profile.
import { test, expect } from '@playwright/test';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { launch, mainWindow, closeApp, callApi } from './helpers/app';
import { doorCall, openDoor, testPort } from './helpers/door';
import { middlePixel, near, solidPng, toneWav } from './helpers/probe-media';

interface Job { id: string; state: string; outputFile: string; error?: string }

const MAGENTA: [number, number, number] = [255, 0, 255];
const SIZE = 64;
/** Frames are bigger than the picture: hardware encoders refuse tiny frames. */
const FRAME = 256;

/** A 256x256 composition whose body is `jsx`, with `head` above it. */
function shot(id: string, head: string, jsx: string): string {
  return `import React from 'react';
import { AbsoluteFill, Audio, Img, staticFile } from 'remotion';
${head}
export const compositionConfig = { id: '${id}', width: ${FRAME}, height: ${FRAME}, fps: 30, durationInFrames: 30 };
const Shot: React.FC = () => (
  <AbsoluteFill style={{ backgroundColor: '#000' }}>
    ${jsx}
  </AbsoluteFill>
);
export default Shot;
`;
}

const fill = `style={{ width: '100%', height: '100%' }}`;

test('door source cannot load a local file from outside itself', async () => {
  test.setTimeout(420_000);
  const profile = mkdtempSync(join(tmpdir(), 'vidtsx-door-asset-'));
  const videos = join(profile, 'videos');
  const outside = join(profile, 'not-allowed');
  mkdirSync(videos, { recursive: true });
  mkdirSync(outside, { recursive: true });
  const png = join(outside, 'probe-magenta.png');
  const wav = join(outside, 'probe-tone.wav');
  writeFileSync(png, solidPng(SIZE, MAGENTA));
  writeFileSync(wav, toneWav());
  const slashed = png.replace(/\\/g, '/');
  const assetUrl = (file: string) => `/asset?path=\${encodeURIComponent(${JSON.stringify(file.replace(/\\/g, '/'))})}`;
  const dataUrl = `data:image/png;base64,${solidPng(SIZE, MAGENTA).toString('base64')}`;

  const cases: Array<{ name: string; source: string; names: string }> = [
    { name: 'static-file', source: shot('static-file', '', `<Img src={staticFile(${JSON.stringify(slashed)})} ${fill} />`), names: 'probe-magenta.png' },
    { name: 'asset-route', source: shot('asset-route', '', `<Img src={\`${assetUrl(png)}\`} ${fill} />`), names: 'probe-magenta.png' },
    { name: 'file-url', source: shot('file-url', '', `<Img src={${JSON.stringify(`file:///${slashed}`)}} ${fill} />`), names: 'probe-magenta.png' },
    {
      name: 'fetch',
      source: shot('fetch', `import { continueRender, delayRender } from 'remotion';
const handle = delayRender('read');
let url = '';
fetch(\`${assetUrl(png)}\`).then((r) => r.blob()).then((b) => { url = URL.createObjectURL(b); continueRender(handle); }, () => continueRender(handle));`,
      `{url ? <img src={url} ${fill} /> : null}`),
      names: 'probe-magenta.png',
    },
    { name: 'audio', source: shot('audio', '', `<Audio src={\`${assetUrl(wav)}\`} />`), names: 'probe-tone.wav' },
  ];

  const app = await launch(profile);
  try {
    const page = await mainWindow(app);
    expect((await callApi<{ success: boolean }>(page, 'settingsSetOutputFolder', { path: videos })).success).toBe(true);
    const port = await testPort();
    const token = await openDoor(page, port);
    const submit = async (source: string): Promise<Job> => {
      const sent = await doorCall(port, '/v1/renders', { token, body: { source } });
      expect(sent.status, sent.body.toString('utf8')).toBe(202);
      return sent.json<{ job: Job }>().job;
    };
    const ended = async (job: Job): Promise<Job> => {
      let last = job;
      await expect
        .poll(async () => {
          last = (await doorCall(port, `/v1/renders/${job.id}`, { token })).json<{ job: Job }>().job;
          return last.state;
        }, { timeout: 180_000, intervals: [1000] })
        .toMatch(/done|error|cancelled/);
      return last;
    };

    // The clean source: its picture travels inside the source, so it renders.
    const clean = await ended(await submit(shot('clean', '', `<Img src=${JSON.stringify(dataUrl)} ${fill} />`)));
    expect(clean.error).toBeUndefined();
    expect(clean.state).toBe('done');
    expect(near(middlePixel(join(videos, 'outside', clean.outputFile), FRAME, FRAME), MAGENTA)).toBe(true);

    // Submit every case first (they queue), then read how each ended.
    const jobs: Array<{ c: (typeof cases)[number]; job: Job }> = [];
    for (const c of cases) jobs.push({ c, job: await submit(c.source) });
    const results: Array<{ c: (typeof cases)[number]; end: Job }> = [];
    for (const { c, job } of jobs) {
      const end = await ended(job);
      const seen = end.state === 'done' && c.name !== 'audio' ? middlePixel(join(videos, 'outside', end.outputFile), FRAME, FRAME) : null;
      console.log(`[T127] ${c.name}: state=${end.state} pixel=${seen ? seen.join(',') : '-'} error=${end.error ?? '-'}`);
      results.push({ c, end });
    }
    for (const { c, end } of results) {
      expect(end.state, c.name).toBe('error');
      expect(end.error, c.name).toContain(c.names);
      expect(end.error, c.name).toContain('outside its own files');
      expect(end.error, c.name).not.toMatch(/\n\s+at |Error:/);
    }

    // Tone.js sound is made in an app window that could read the disk, so door source never gets it.
    const tone = await ended(await submit(shot('tone', "import * as Tone from 'tone';\nexport const keep = Tone.now;", '<div />')));
    expect(tone.state).toBe('error');
    expect(tone.error).toContain('Tone.js sound is not available for TSX sent through outside access');
  } finally {
    await closeApp(app);
    rmSync(profile, { recursive: true, force: true });
  }
});
