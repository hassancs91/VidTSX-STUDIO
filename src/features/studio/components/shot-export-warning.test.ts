// The early warning on screen: a shot's card and the Export dialog show why
// export will refuse a shot, and show nothing for a shot that exports.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import type { StudioProject, StudioShot } from '@shared/types/studio';
import type { ShotModuleLoader } from '../services/shot-module-loader';

vi.mock('@renderer/components/NativeSelect', () => ({ NativeSelect: () => null }));

const { ShotCard } = await import('./ShotCard');
const { ExportDialog } = await import('./ExportDialog');

const REASON = 'It uses "three", which export does not support. Ask the assistant for a version without it.';
const SHOWN = REASON.replaceAll('"', '&quot;');
const shot = (id: string, status = 'ready') => ({ id, name: `Shot ${id}`, kind: 'overlay', status, activeVersion: 1 }) as unknown as StudioShot;
const nothing = () => undefined;

describe('ShotCard', () => {
  const card = (props: { exportProblem?: string; density?: 'grid' | 'list'; status?: string }) =>
    renderToStaticMarkup(
      createElement(ShotCard, {
        shot: shot('a', props.status), density: props.density ?? 'grid', progress: null, used: 1,
        onAdd: nothing, onRemove: nothing, onCancel: nothing,
        ...(props.exportProblem ? { exportProblem: props.exportProblem } : {}),
      }),
    );

  it.each(['grid', 'list'] as const)('%s: a button the keyboard reaches, described by the reason', (density) => {
    const html = card({ exportProblem: REASON, density });
    const button = /<button[^>]*aria-label="Can&#x27;t export: Shot a"[^>]*>/.exec(html)?.[0] ?? '';
    expect(button).toContain('aria-expanded="false"');
    expect(button).not.toContain('tabindex="-1"');
    const id = /aria-describedby="([^"]+)"/.exec(button)?.[1];
    expect(html).toMatch(new RegExp(`<p id="${id}"[^>]*>${SHOWN.replace(/[.?]/g, '\\$&')}</p>`));
  });

  it('no warning for a shot that exports, or one being made again', () => {
    expect(card({})).not.toContain("data-shot-export-warning");
    expect(card({ exportProblem: REASON, status: 'generating' })).not.toContain("data-shot-export-warning");
  });
});

describe('ExportDialog', () => {
  const project = {
    id: 'p', name: 'p', settings: { width: 1280, height: 720, fps: 30, agent: {} }, assets: [],
    shots: [shot('good'), shot('bad'), shot('later'), shot('unused')],
    timeline: {
      tracks: [{
        id: 'v1', kind: 'video', name: 'V1',
        clips: ['good', 'bad', 'bad', 'later'].map((shotId, i) => ({
          id: `c${i}`, kind: 'tsx', tsx: { shotId, mode: 'cutaway' }, timelineStart: i * 2, duration: 2, sourceIn: 0,
        })),
      }],
    },
  } as unknown as StudioProject;
  const dialog = (exportProblems: Record<string, string>, range?: { rangeIn: number; rangeOut: number }, loaded = { settled: 0, total: 0 }) => {
    const snapshot = { synced: true, components: {}, ...loaded, failed: 0, exportProblems };
    const shotLoader = { subscribe: () => nothing, getSnapshot: () => snapshot } as unknown as ShotModuleLoader<never>;
    return renderToStaticMarkup(
      createElement(ExportDialog, { isOpen: true, onClose: nothing, rangeLabel: null, project, shotLoader, onExport: async () => true, ...(range ? { range } : {}) }),
    );
  };

  it('lists each refused shot on the timeline once, with its reason', () => {
    const html = dialog({ bad: REASON, later: 'Its file is missing.', unused: 'Not on the timeline.' });
    expect(html).toContain('These 2 shots stop the export');
    expect(html.match(/<li/g)).toHaveLength(2);
    expect(html).toContain('Shot bad:');
    expect(html).toContain(SHOWN);
    expect(html).toContain('Shot later:');
    expect(html).not.toContain('Not on the timeline.');
    expect(html).not.toContain('Shot good');
  });

  it('a range lists only the shots inside it', () => {
    const problems = { bad: REASON, later: 'Its file is missing.' };
    expect(dialog(problems, { rangeIn: 2, rangeOut: 6 })).toContain('This shot stops the export');
    expect(dialog(problems, { rangeIn: 0, rangeOut: 2 })).not.toContain('data-export-refused');
  });

  it('shows no list when every shot exports', () => {
    expect(dialog({})).not.toContain('data-export-refused');
  });

  it('says so while shots are still being checked, with or without a list, and stops when all are', () => {
    expect(dialog({}, undefined, { settled: 1, total: 4 })).toContain('Checking your shots…');
    const both = dialog({ bad: REASON }, undefined, { settled: 2, total: 4 });
    expect(both).toContain('This shot stops the export');
    expect(both).toContain('Checking your shots…');
    expect(dialog({ bad: REASON }, undefined, { settled: 4, total: 4 })).not.toContain('Checking your shots…');
  });
});
