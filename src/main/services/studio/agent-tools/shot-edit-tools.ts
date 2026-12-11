// edit_tsx_shot: change an existing TSX shot by instruction, as the Inspector's
// Edit box does. The builder edits the active version and saves the next one;
// the timeline's clips of that shot show it at once and the older versions
// stay in the shot's history. This is how a feedback note on a shot is applied.

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { shotGenerator, ShotCancelledError } from '../shot-generator';
import { budgetSchema } from '../../agents/tools/composition-args';
import { buildOutcomeLines, pickResultStills } from '../../agents/tools/build-result';
import { readResultImages } from '../../agents/tools/composition-build';
import { emitProgress, emitTool, errorText, text, type StudioTool, type StudioToolContext } from './types';

export function buildShotEditTools(ctx: StudioToolContext): StudioTool[] {
  const { req, signal, providerId, state } = ctx;

  /** The shot's active version as this turn knows it: an edit of this turn, a
   *  shot generated this turn, else the editor's snapshot at turn start. */
  const activeVersionOf = (shotId: string): number | undefined => {
    const edited = state.editedShotVersions?.get(shotId);
    if (edited !== undefined) return edited;
    const shot = state.generatedShots.get(shotId) ?? req.shots.find((s) => s.id === shotId);
    return shot && shot.status === 'ready' ? shot.activeVersion : undefined;
  };

  const editTool = tool(
    'edit_tsx_shot',
    'Change ONE existing TSX shot by instruction: the TSX builder edits the shot\'s active version, looks at the frames and saves the result as the NEXT version (minutes, like a build). Every clip of that shot on the timeline shows the new version at once; the older versions stay in the shot\'s history and the user can switch back in the Inspector. Use it when the user asks for a change to a shot that exists, or left feedback on it — never build a replacement shot for a change. The instruction must stand alone: say what to change and where, in pixels when a drawing gave you positions.',
    {
      shotId: z.string().min(1).describe('The shot id from the pool, list_shots or view_feedback'),
      instruction: z.string().min(1).max(4000).describe('What to change, concretely and self-contained'),
      budget: budgetSchema,
    },
    async (args) => {
      const version = activeVersionOf(args.shotId);
      if (version === undefined) {
        return text(`Unknown or not-ready shot id "${args.shotId}". Call list_shots for the shots that can be edited.`, true);
      }
      if (shotGenerator.isRunning(req.projectId, args.shotId)) {
        return text('This shot is already building. Wait for it, or ask the user to cancel it first.', true);
      }
      emitTool(ctx, 'edit_tsx_shot', `${args.shotId}: ${args.instruction.slice(0, 60)}`);
      try {
        const { shot, build } = await shotGenerator.edit({
          projectId: req.projectId,
          shotId: args.shotId,
          activeVersion: version,
          instruction: args.instruction,
          ...(args.budget ? { budget: args.budget } : {}),
          ...(providerId ? { providerId } : {}),
          ...(req.shotModel || req.model ? { model: req.shotModel || req.model } : {}),
          signal,
          onProgress: (message, percent) => emitProgress(ctx, 'edit_tsx_shot', message, percent),
        });
        state.editedShotVersions ??= new Map();
        state.editedShotVersions.set(shot.id, shot.activeVersion);
        const { stills, images } = await readResultImages(pickResultStills(build?.stills ?? []));
        const lines = [
          `Shot "${shot.id}" is now on v${shot.activeVersion} (was v${version}). It shows on the timeline already; v${version} is kept in the shot's history.`,
          ...buildOutcomeLines(build, stills),
          'Check the frames below against what was asked before you tell the user it is done. If this answered a feedback item, call answer_feedback next.',
        ];
        return {
          content: [
            { type: 'text' as const, text: lines.join('\n') },
            ...images.map((image) => ({ type: 'image' as const, data: image.data, mimeType: image.mimeType })),
          ],
        };
      } catch (err) {
        if (err instanceof ShotCancelledError) {
          return text(
            signal.aborted
              ? 'The shot edit was cancelled: this turn was stopped. The shot is unchanged.'
              : 'The shot edit was cancelled by the user, so the shot is unchanged. Do not edit it again unless they ask.',
          );
        }
        return text(`The shot edit failed and the shot is unchanged: ${errorText(err)}`, true);
      }
    },
  );

  return [editTool];
}
