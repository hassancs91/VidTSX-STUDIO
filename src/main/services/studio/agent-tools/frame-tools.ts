// view_frames: the assistant LOOKS at the footage. One frame, or a spread of
// frames over a range, from one asset (source seconds) or from the timeline
// (timeline seconds: the footage playing there). Every picture comes with its
// time, so a range found by looking can go to propose_cuts as it is.
// A timeline moment with more on screen than one plain piece of footage (a
// shot, captions, a filter, a second layer) is drawn as the viewer sees it,
// through the export path (composite-views.ts); the rest stays the fast grab.
// Read-only, so it runs while a review is open.

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { logEngine } from '../../../../logging/log-engine';
import type { StudioMediaAsset, StudioProject } from '../../../../shared/types/studio';
import { renderCompositeViews } from '../composite-views';
import { FRAME_VIEW_MAX, frameViewSpan, frameViewTimes, grabFrameView, onScreenBesidesFootage, timelinePictureAt } from '../frame-views';
import { loadProject } from '../project-store';
import { emitProgress, emitTool, errorText, text, type StudioTool, type StudioToolContext } from './types';

const log = logEngine.createLogger('StudioAgent');

export const VIEW_FRAMES_DESCRIPTION =
  'LOOK at the footage: returns pictures with their times. `at` gives one frame; `from` + `to` (+ `count`, 2 to ' +
  `${FRAME_VIEW_MAX}, default 6) give frames spread evenly over the range, both ends included. With \`assetId\` the times are ` +
  'seconds inside that file. Without it they are timeline seconds and each picture is named with the asset id and ' +
  'source time of the footage playing there. Where a shot, captions, a filter, a transition or a second layer is on screen the ' +
  'picture is the timeline AS THE VIEWER SEES IT (about a second or more per such frame, so ask only for the frames you ' +
  'need); `footageOnly: true` skips that and shows the bare footage, fast: use it when only the footage matters (finding ' +
  'where a scene starts or ends). Use it whenever the cut depends ' +
  'on what is ON SCREEN (no speech, "cut the part where X is visible"): look at a spread first, then a narrower spread ' +
  'around each change until the first and last frame of the part are known.';

type Content = { type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string };

function clock(seconds: number): string {
  const m = Math.floor(seconds / 60);
  return `${m}:${(seconds - m * 60).toFixed(2).padStart(5, '0')}`;
}

function fileName(asset: StudioMediaAsset): string {
  return asset.path.split(/[\\/]/).pop() ?? asset.id;
}

interface Wanted {
  label: string;
  asset?: StudioMediaAsset;
  sourceSeconds?: number;
  /** Timeline looks: the moment, and what is on screen besides the footage. */
  timelineSeconds?: number;
  besides?: string[];
}

const DRAWN = (besides: string[]) => `; drawn as the viewer sees it, with ${besides.join(', ')}`;
const NOT_DRAWN = (besides: string[]) => `; on screen but not drawn: ${besides.join(', ')}`;

function wantedFromAsset(asset: StudioMediaAsset, times: number[]): Wanted[] {
  return times.map((t) => ({ label: `${clock(t)} (${t.toFixed(3)} s) into ${fileName(asset)}`, asset, sourceSeconds: t }));
}

function wantedFromTimeline(project: StudioProject, extra: readonly StudioMediaAsset[], times: number[]): Wanted[] {
  return times.map((t) => {
    const under = timelinePictureAt(project.timeline, [...project.assets, ...extra], project.shots ?? [], t);
    const besides = onScreenBesidesFootage(project.timeline, project.shots ?? [], project.captions?.enabled === true, t);
    if (!under.asset || under.sourceSeconds === undefined) {
      return { label: `timeline ${clock(t)}: no footage or image plays here`, timelineSeconds: t, besides };
    }
    return {
      label: `timeline ${clock(t)} = ${fileName(under.asset)} (asset "${under.asset.id}") at source ${under.sourceSeconds.toFixed(3)} s`,
      asset: under.asset,
      sourceSeconds: under.sourceSeconds,
      timelineSeconds: t,
      besides,
    };
  });
}

export function buildFrameTools(ctx: StudioToolContext): StudioTool[] {
  const viewFrames = tool(
    'view_frames',
    VIEW_FRAMES_DESCRIPTION,
    {
      assetId: z.string().optional().describe('Look inside this asset (times = source seconds). Omit to look at the timeline (times = timeline seconds).'),
      at: z.number().min(0).optional().describe('One frame at this time, seconds'),
      from: z.number().min(0).optional().describe('Start of a spread, seconds'),
      to: z.number().min(0).optional().describe('End of a spread, seconds'),
      count: z.number().int().min(2).max(FRAME_VIEW_MAX).optional().describe('Frames in the spread (default 6)'),
      footageOnly: z.boolean().optional().describe('Timeline looks: true = the bare footage only, fast; shots, captions and filters are named, not drawn'),
    },
    async (args) => {
      const times = frameViewTimes(args);
      emitTool(ctx, 'view_frames', typeof times === 'string' ? undefined : times.length === 1 ? clock(times[0]) : `${times.length} frames, ${clock(times[0])}–${clock(times[times.length - 1])}`);
      if (typeof times === 'string') return text(times, true);

      let project: StudioProject;
      try {
        project = await loadProject(ctx.req.projectId);
      } catch (err) {
        return text(`Could not read the project: ${errorText(err)}`, true);
      }
      const imported = [...ctx.state.importedAssets.values()];
      let wanted: Wanted[];
      if (args.assetId !== undefined) {
        const asset = [...project.assets, ...imported].find((a) => a.id === args.assetId);
        if (!asset) return text(`Unknown asset id ${args.assetId}. Use an id from the project inventory.`, true);
        if (asset.kind === 'audio') return text(`${fileName(asset)} is sound only: there is no picture to look at.`, true);
        const duration = asset.probe.duration;
        if (asset.kind === 'video' && duration > 0 && times[0] > duration) {
          return text(`${fileName(asset)} is ${duration.toFixed(2)} s long; ${times[0].toFixed(2)} s is past its end.`, true);
        }
        wanted = wantedFromAsset(asset, asset.kind === 'video' && duration > 0 ? times.map((t) => Math.min(t, duration)) : times);
      } else {
        wanted = wantedFromTimeline(project, imported, times);
      }

      // The moments with more on screen than the footage, drawn in one go.
      const composite = new Map<number, Buffer>();
      const whole = args.footageOnly === true ? [] : wanted.filter((f) => f.timelineSeconds !== undefined && (f.besides?.length ?? 0) > 0);
      if (whole.length > 0) {
        if (ctx.signal.aborted) return text('Cancelled.', true);
        emitProgress(ctx, 'view_frames', `Drawing ${whole.length} timeline picture${whole.length === 1 ? '' : 's'}…`);
        try {
          const pictures = await renderCompositeViews(project, whole.map((f) => f.timelineSeconds as number), ctx.signal);
          whole.forEach((f, i) => composite.set(f.timelineSeconds as number, pictures[i]));
        } catch (err) {
          if (ctx.signal.aborted) return text('Cancelled.', true);
          // The footage alone is still a true picture; the label says what is missing.
          log.error('view_frames: the timeline picture could not be rendered', err);
        }
      }

      const content: Content[] = [];
      let shown = 0;
      for (const [i, frame] of wanted.entries()) {
        if (ctx.signal.aborted) return text('Cancelled.', true);
        const besides = frame.besides ?? [];
        const drawn = frame.timelineSeconds !== undefined ? composite.get(frame.timelineSeconds) : undefined;
        const head = `Frame ${i + 1} of ${wanted.length}: ${frame.label}${besides.length === 0 ? '' : drawn ? DRAWN(besides) : NOT_DRAWN(besides)}`;
        if (drawn) {
          content.push({ type: 'text', text: head }, { type: 'image', data: drawn.toString('base64'), mimeType: 'image/jpeg' });
          shown += 1;
          continue;
        }
        if (!frame.asset || frame.sourceSeconds === undefined) {
          content.push({ type: 'text', text: head });
          continue;
        }
        try {
          const jpeg = await grabFrameView(frame.asset, frame.sourceSeconds, ctx.signal);
          const span = frameViewSpan(frame.asset, frame.sourceSeconds);
          const lasts = span ? `; this frame lasts from ${span.start.toFixed(3)} to ${span.end.toFixed(3)} s in the file` : '';
          content.push({ type: 'text', text: head + lasts }, { type: 'image', data: jpeg.toString('base64'), mimeType: 'image/jpeg' });
          shown += 1;
        } catch (err) {
          log.error('view_frames: a frame could not be read', err);
          content.push({ type: 'text', text: `${head} — this frame could not be read from the file.` });
        }
      }
      if (shown === 0) {
        return { content: [{ type: 'text' as const, text: `No picture could be shown.\n${content.map((c) => (c.type === 'text' ? c.text : '')).filter(Boolean).join('\n')}` }], isError: true };
      }
      content.push({
        type: 'text',
        text: 'Times next to each picture are exact. To cut a part you found by looking, give propose_cuts the SOURCE seconds with exact: true: from the start of the first frame to remove to the end of the last one.',
      });
      return { content };
    },
  );

  return [viewFrames];
}
