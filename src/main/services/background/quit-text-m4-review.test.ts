// Review T27 (worker 41): expected failures for fix task T117. The quit
// question and the update's "Install now" step both promise that a stopped
// render goes back to the queue and starts again. Work a flow, Studio or the
// builder started (an attached job) does not: on the next launch it is failed
// with ATTACHED_GONE (recover.ts). The words must not promise a restart to it.

import { describe, it, expect } from 'vitest';
import fs from 'fs';
import path from 'path';
import { quitQuestion } from './quit-guard';
import { attachedJobRecord, ATTACHED_GONE } from '../render-queue/attached-jobs';
import { recoverAfterRestart } from '../render-queue/recover';

const promisesRestartToAll = (text: string): boolean => /starts? again/i.test(text) && !/\bflows?\b|builder/i.test(text);

describe('quit and update words vs work a feature started (T117)', () => {
  it('fact: a flow render cut off by a quit is failed on the next launch, not run again', () => {
    const job = { ...attachedJobRecord({ kind: 'render', label: 'clip.mp4', outputPath: 'C:/out/clip.mp4' }, { source: 'flow', name: 'Demo' }, 0), status: 'queued' as const };
    const { changed } = recoverAfterRestart([job], 1);
    expect(changed[0]).toMatchObject({ status: 'error', error: ATTACHED_GONE });
  });

  it.fails('the quit question does not promise every stopped render a restart', () => {
    expect(promisesRestartToAll(quitQuestion(1).detail)).toBe(false);
  });

  it.fails('the update\'s "Install now" step does not promise every stopped render a restart', () => {
    const file = path.resolve(__dirname, '..', '..', '..', 'renderer', 'components', 'UpdateInstallConfirm.tsx');
    const text = fs.readFileSync(file, 'utf8').replace(/\s+/g, ' ');
    const busyStep = text.slice(text.indexOf('data-update-install-busy'), text.indexOf('Install now', text.indexOf('data-update-install-busy') + 400));
    expect(promisesRestartToAll(busyStep)).toBe(false);
  });
});
