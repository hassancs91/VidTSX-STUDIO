// list_feedback / view_feedback / answer_feedback: the notes and drawings the
// user left on the live preview (the Feedback tab, `<project>/feedback/`).
// The assistant reads them, acts through its usual tools, and answers each
// item with what it did. It never deletes or rewrites the user's words.

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import type { StudioFeedbackFormat } from '../../../../shared/types/studio-feedback';
import { answerFeedbackItem, loadFeedback, readFeedbackImage } from '../project-feedback';
import { loadProject } from '../project-store';
import { formatFeedbackItem, formatFeedbackList } from './feedback-listing';
import { emitTool, errorText, text, type StudioTool, type StudioToolContext } from './types';

/** A frame picture larger than this is described in words only. */
const PICTURE_BYTES_CAP = 4 * 1024 * 1024;

async function projectFormat(projectId: string): Promise<StudioFeedbackFormat> {
  const { settings } = await loadProject(projectId);
  return { fps: settings.fps, width: settings.width, height: settings.height };
}

export function buildFeedbackTools(ctx: StudioToolContext): StudioTool[] {
  const { req } = ctx;

  const listTool = tool(
    'list_feedback',
    'List the feedback the user left on the preview: timed notes and drawings, each with an id, its time on the timeline and its text. Open items wait for you; status "all" also lists the answered ones. Call it when the user says to apply, fix or look at their feedback, notes, comments or drawings, and whenever the state of the edit says open feedback is waiting.',
    { status: z.enum(['open', 'all']).optional().describe('"open" (default) or "all"') },
    async (args) => {
      emitTool(ctx, 'list_feedback');
      try {
        const doc = await loadFeedback(req.projectId, await projectFormat(req.projectId));
        return text(formatFeedbackList(doc.items, args.status === 'all'));
      } catch (err) {
        return text(`Could not read the feedback: ${errorText(err)}`, true);
      }
    },
  );

  const viewTool = tool(
    'view_feedback',
    'Read ONE feedback item in full before acting on it: the text, the clips, shots and assets that were under the playhead (shot id and version, or asset id and the time inside the file), the drawing as positions in project pixels, and the picture of the frame with the drawing on it.',
    { id: z.number().int().min(1).describe('The item id from list_feedback') },
    async (args) => {
      emitTool(ctx, 'view_feedback', `#${args.id}`);
      try {
        const format = await projectFormat(req.projectId);
        const doc = await loadFeedback(req.projectId, format);
        const item = doc.items.find((i) => i.id === args.id);
        if (!item) return text(`There is no feedback item #${args.id}. Call list_feedback for the ids.`, true);
        const png = item.drawing ? await readFeedbackImage(req.projectId, item.id) : null;
        const picture = png && png.length <= PICTURE_BYTES_CAP ? png : null;
        return {
          content: [
            { type: 'text' as const, text: formatFeedbackItem(item, format, picture !== null) },
            ...(picture ? [{ type: 'image' as const, data: picture.toString('base64'), mimeType: 'image/png' }] : []),
          ],
        };
      } catch (err) {
        return text(`Could not read feedback item #${args.id}: ${errorText(err)}`, true);
      }
    },
  );

  const answerTool = tool(
    'answer_feedback',
    'Answer ONE feedback item after you acted on it: saves a one-line reply the user reads in the Feedback tab and marks the item done. When what you did waits in the review card (propose_cuts, propose_shots, insert_asset without apply) the item is NOT done yet: it stays open with your reply and closes by itself when the user applies the card; a rejected card leaves it open. The reply says only WHAT changed ("Cut 3.2–5.0 s", "Made the title red"): never write "done", "proposed", "waiting in the review card" or any other state in it, the Feedback tab shows the state beside your reply. If you did not do what was asked, leave the item open (status "open") and say why in the reply. Never answer an item you did not act on.',
    {
      id: z.number().int().min(1).describe('The item id'),
      reply: z.string().min(1).max(2000).describe('One line: what changed (no state words), or why you did not do it'),
      status: z.enum(['done', 'open']).optional().describe('"done" (default), or "open" to reply without closing it'),
      inReviewCard: z
        .boolean()
        .optional()
        .describe('true: what you did for this item waits in the review card. false: it is already in the edit (a shot edit, an applied card). Default: true when you made a review card this turn.'),
    },
    async (args) => {
      emitTool(ctx, 'answer_feedback', `#${args.id}`);
      try {
        const status = args.status ?? 'done';
        // A card made this turn, else the one already open in the review panel.
        const cardId = ctx.state.proposalId ?? (args.inReviewCard === true ? req.openProposal?.id : undefined) ?? null;
        const waits = status === 'done' && (args.inReviewCard ?? ctx.state.proposalId !== null);
        if (waits && !cardId) {
          return text(`There is no review card for item #${args.id} to wait in. If the change is already in the edit, answer with inReviewCard: false.`, true);
        }
        const { doc } = await answerFeedbackItem(req.projectId, await projectFormat(req.projectId), args.id, {
          status,
          reply: args.reply,
          ...(waits && cardId ? { card: cardId } : {}),
        });
        const open = doc.items.filter((i) => i.status !== 'done').length;
        const outcome = waits
          ? 'has your reply and stays open until the user applies the review card (a rejected card leaves it open)'
          : `${status === 'done' ? 'marked done' : 'left open'} with your reply`;
        return text(`Item #${args.id} ${outcome}. ${open} open item${open === 1 ? '' : 's'} left.`);
      } catch (err) {
        return text(`Could not answer feedback item #${args.id}: ${errorText(err)}`, true);
      }
    },
  );

  return [listTool, viewTool, answerTool];
}
