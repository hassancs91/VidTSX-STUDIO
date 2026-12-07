// Agent renders in the main-process queue (release-1.6 PLAN step 1, T102):
// submit a session's render, follow it to a filed video, reconcile a session
// opened later, and keep a double click on "Send to render queue" to one job.
// `AgentService` owns the sessions and calls in here; nothing here knows the
// runner or the chat.

import { randomUUID } from 'crypto';
import type { AgentJobRequest, AgentRunEvent } from '../../../shared/types/agents';
import { slugify } from '../library/library-filing';
import { applyRenderJobUpdate, buildQueueRequest, type RenderJobUpdate } from './render-jobs';
import { openRenderJobFor, reconcileSessionRenderJobs } from './render-job-reconcile';
import { RenderJobFollower, type RenderJobOwner } from './render-job-follow';
import { toQueueSubmit, type RenderQueuePort } from './render-queue-port';
import { renderJobDeps, sessionKey, type AgentSessionContext, type JobReporting } from './session-context';
import { logEngine } from '../../../logging/log-engine';

const log = logEngine.createLogger('AgentRenders');

export interface AgentRendersDeps {
  port: RenderQueuePort;
  /** The open session's context (the service caches stores per session). */
  context(agentId: string, sessionId: string): Promise<AgentSessionContext>;
  reporting(): JobReporting;
  emit(event: AgentRunEvent): void;
}

export class AgentRenders {
  private readonly follower: RenderJobFollower;
  /** Send-to-queue requests in flight, so a double click makes one job. */
  private readonly enqueuing = new Map<string, Promise<void>>();

  constructor(private readonly deps: AgentRendersDeps) {
    this.follower = new RenderJobFollower({
      port: deps.port,
      apply: (owner, update) => this.apply(owner, update),
      onError: (jobId, err) =>
        log.error('Could not record an agent render update', {
          jobId,
          error: err instanceof Error ? err.message : String(err),
        }),
    });
  }

  /** Session open: settle what the queue finished meanwhile, follow the rest. */
  async reconcile(ctx: AgentSessionContext): Promise<void> {
    const rows = await this.deps.port.list();
    const live = await reconcileSessionRenderJobs(renderJobDeps(ctx, this.deps.reporting()), rows);
    for (const job of live) {
      if (this.follower.isFollowing(job.payload.jobId)) continue;
      const now = ctx.store.get(job.id);
      await this.follower.follow(
        job.payload.jobId,
        { agentId: ctx.session.agentId, sessionId: ctx.session.id, artifactId: job.id },
        now?.kind === 'job' ? now.payload.status : undefined,
      );
    }
  }

  /**
   * Submit a render to the main-process queue and follow it there. Only the
   * session knows the library folder the output belongs in, so
   * `buildQueueRequest` completes the tool's half-request first. The
   * `job-request` event only tells an open chat that the render was queued.
   */
  async submit(agentId: string, sessionId: string, request: AgentJobRequest): Promise<void> {
    const ctx = await this.deps.context(agentId, sessionId);
    const deps = renderJobDeps(ctx, this.deps.reporting());
    try {
      const completed = await buildQueueRequest(ctx, request);
      const submit = completed ? toQueueSubmit(completed) : null;
      if (!completed || !submit) throw new Error('The render request does not name a composition to render.');
      await this.deps.port.submit(submit);
      this.deps.emit({ sessionId, kind: 'job-request', request: completed });
      await this.follower.follow(request.jobId, { agentId, sessionId, artifactId: request.artifactId });
    } catch (err) {
      log.error('Could not queue an agent render', {
        sessionId,
        jobId: request.jobId,
        error: err instanceof Error ? err.message : String(err),
      });
      await applyRenderJobUpdate(deps, {
        artifactId: request.artifactId,
        status: 'failed',
        error: 'The render could not be added to the queue. See the log for details.',
      });
    }
  }

  /**
   * "Send to render queue" from the action bar — the same flow the tool takes,
   * so a user-started render and an agent-started one produce the same
   * artifacts and the same follow-up note. A second request for a composition
   * whose render is still open (a double click, a retry) is the same request.
   */
  async enqueue(agentId: string, sessionId: string, artifactId: string): Promise<void> {
    const key = `${sessionKey(agentId, sessionId)}/${artifactId}`;
    const inFlight = this.enqueuing.get(key);
    if (inFlight) return inFlight;
    const run = this.enqueueOnce(agentId, sessionId, artifactId);
    this.enqueuing.set(key, run);
    try {
      await run;
    } finally {
      this.enqueuing.delete(key);
    }
  }

  private async enqueueOnce(agentId: string, sessionId: string, artifactId: string): Promise<void> {
    const ctx = await this.deps.context(agentId, sessionId);
    const composition = ctx.store.get(artifactId);
    if (!composition || composition.kind !== 'composition') {
      throw new Error('Only a composition can be sent to the render queue.');
    }
    if (openRenderJobFor(ctx.store.list(), composition.id)) return;
    const jobId = randomUUID();
    const job = await ctx.store.add(
      {
        kind: 'job',
        title: `Render — ${composition.title}`,
        payload: { jobId, job: 'render', status: 'pending', compositionArtifactId: composition.id },
      },
      { tool: 'render_composition', callId: 'action-bar' },
    );
    this.deps.emit({ sessionId, kind: 'artifact', artifact: job });
    await this.submit(agentId, sessionId, {
      artifactId: job.id,
      jobId,
      job: 'render',
      compositionArtifactId: composition.id,
      config: composition.payload.config,
      outputName: slugify(composition.title, 'render'),
    });
  }

  /** One state change of an agent render, folded into its session. */
  private async apply(owner: RenderJobOwner, update: RenderJobUpdate): Promise<void> {
    const ctx = await this.deps.context(owner.agentId, owner.sessionId);
    await applyRenderJobUpdate(renderJobDeps(ctx, this.deps.reporting()), update);
  }
}
