// propose_cuts — the editorial pass: agent-authored source spans, snapped to
// the real audio, landing in the review card as a cut-plan proposal.

import { tool } from '@anthropic-ai/claude-agent-sdk';
import { z } from 'zod';
import { logEngine } from '../../../../logging/log-engine';
import { formatCutQaLine } from '../../../../shared/studio/cut-qa';
import { formatQaUncheckedForAgent } from '../../../../shared/studio/cut-qa-flags';
import { readTranscriptFile } from '../asset-transcriber';
import { loadRmsEnvelope } from '../cut-plan-runner';
import { resolveProjectCutStyle } from '../cut-style-store';
import { buildExactProposal, tidyExactSpans } from '../exact-cuts';
import { EDITORIAL_CATEGORIES, buildEditorialProposal, snapEditorialCuts } from '../editorial-cuts';
import { cutRunLine } from './cut-run-line';
import { emitTool, findProjectAsset, reviewBlocked, text, type StudioTool, type StudioToolContext } from './types';

const log = logEngine.createLogger('StudioAgent');

export function buildCutTools(ctx: StudioToolContext): StudioTool[] {
  const { req } = ctx;

  const proposeCuts = tool(
    'propose_cuts',
    'Submit cuts for one asset as source-time spans (seconds). Spans are snapped to the real audio and land in the review card where the user accepts or vetoes each cut. Call at most once per pass, with ALL the cuts. With `exact: true` the spans are cut as given: no transcript needed, nothing snapped — for a range the user named, or one you found by looking at the frames (view_frames).',
    {
      assetId: z.string().describe('Asset id from the project inventory'),
      cuts: z
        .array(
          z.object({
            start: z.number().describe('Span start, source seconds (use word bounds from the transcript)'),
            end: z.number().describe('Span end, source seconds'),
            category: z.enum(EDITORIAL_CATEGORIES),
            note: z.string().describe('Why this goes and which take wins — shown to the user'),
            feedbackId: z.number().int().min(1).optional().describe('The feedback item this cut answers, when it answers one'),
          }),
        )
        .min(1),
      summary: z.string().describe('One line describing the pass, shown in the review header'),
      exact: z
        .boolean()
        .optional()
        .describe('true when the range is known exactly without the audio: the user named it (a feedback note over a range, seconds in chat), or you saw its first and last frame with view_frames. Never for cuts in speech you chose from a transcript: those need the snapping.'),
    },
    async (args) => {
      emitTool(ctx, 'propose_cuts', `${args.cuts.length} cut${args.cuts.length === 1 ? '' : 's'}`);
      if (reviewBlocked(ctx)) {
        return text('A cut proposal is already open in the review card. Ask the user to apply or reject it first, then try again.', true);
      }
      const asset = findProjectAsset(ctx, args.assetId);
      if (!asset) {
        return text(`Unknown asset id ${args.assetId}. Use an id from the project inventory.`, true);
      }
      if (args.exact) {
        const tidy = tidyExactSpans(args.cuts, asset.durationSeconds);
        if (tidy.spans.length === 0) {
          return text(`No usable range: ${tidy.notes.join('; ')}. Give source seconds inside the file.`, true);
        }
        const exactCard = buildExactProposal({ assetId: args.assetId, summary: args.summary, ...tidy });
        ctx.state.proposalId = exactCard.id;
        ctx.emit({ projectId: req.projectId, kind: 'proposal', proposal: exactCard });
        return text(
          `Proposal created: ${tidy.spans.length} exact cut${tidy.spans.length === 1 ? '' : 's'} (−${tidy.removedSeconds.toFixed(1)} s). ` +
            `${tidy.notes.length > 0 ? `Adjustments: ${tidy.notes.join('; ')}. ` : ''}` +
            'It is now in the review card for the user to apply. Do not call propose_cuts again.',
        );
      }
      const file = await readTranscriptFile(req.projectId, args.assetId);
      if (!file?.words || file.words.length === 0) {
        return text('No word-level transcript for this asset — call get_transcript first. If the user named the exact range to remove, or the cut is about what is on screen (look with view_frames), call propose_cuts again with exact: true instead; that needs no transcript.', true);
      }

      let envelope;
      try {
        envelope = await loadRmsEnvelope(req.projectId, args.assetId, asset.path);
      } catch (err) {
        log.error('Editorial pass: envelope load failed', err);
        return text('Could not load the audio envelope for this asset, so cut edges cannot be snapped. Ask the user to re-import or check the source file.', true);
      }

      // The same resolved style Auto Cut uses (B2); the snapper keeps pause
      // compression off — silence removal is Auto Cut's job.
      let cut;
      try {
        cut = await resolveProjectCutStyle(req.projectId);
      } catch (err) {
        log.error('Editorial pass: cut style unreadable', err);
        return text('Could not read the cut style, so cut edges cannot be snapped. Ask the user to check the app installation.', true);
      }
      const snapped = snapEditorialCuts({
        spans: args.cuts,
        words: file.words,
        duration: envelope.duration(),
        envelope,
        features: file.features,
        style: cut.style,
      });
      if (snapped.items.length === 0) {
        return text(`No usable cuts survived validation (${snapped.notes.join('; ') || 'all spans empty or out of range'}). Check the span times against the transcript.`, true);
      }

      const proposal = buildEditorialProposal({
        assetId: args.assetId,
        items: snapped.items,
        removedSeconds: snapped.removedSeconds,
        sourceDuration: envelope.duration(),
        engine: file.engine,
        summary: args.summary,
        qaNotes: snapped.notes,
        ...(snapped.qa ? { qa: snapped.qa } : {}),
      });
      ctx.state.proposalId = proposal.id;
      ctx.emit({ projectId: req.projectId, kind: 'proposal', proposal });

      const counts = new Map<string, number>();
      for (const item of snapped.items) counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
      const breakdown = [...counts.entries()].map(([cat, n]) => `${n} ${cat}`).join(', ');
      return text(
        `Proposal created: ${snapped.items.length} cuts (−${snapped.removedSeconds.toFixed(1)} s; ${breakdown}). ` +
          `${snapped.notes.length > 0 ? `Adjustments: ${snapped.notes.join('; ')}. ` : ''}` +
          `${snapped.qa ? `${formatCutQaLine(snapped.qa)}. ` : ''}` +
          formatQaUncheckedForAgent(proposal.items) +
          (await cutRunLine(ctx, 'editorial', { current: proposal })) +
          'It is now in the review card — summarize your findings for the user and let them review. Do not call propose_cuts again.',
      );
    },
  );

  return [proposeCuts];
}
