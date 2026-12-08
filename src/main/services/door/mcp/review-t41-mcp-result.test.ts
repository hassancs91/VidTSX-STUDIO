// Review T41 (worker 55), finding T137: plan step 5 says the MCP server offers
// "the same calls as tools", and its gate repeats "submits three renders,
// follows progress, cancels one and downloads a result" from a Claude Code
// session over MCP. The tools stop at submit/status/wait/cancel/list, and a
// finished job's view carries only the output file's base name, so an MCP
// caller (and a remote one through a tunnel, plan section 5) cannot reach
// the file it rendered.
import { describe, expect, it } from 'vitest';
import { DOOR_TOOL_NAMES } from './door-mcp-tools';
import { doorJob } from '../job-view';
import type { RenderQueueJob } from '../../../../shared/ipc/types';

const done: RenderQueueJob = {
  id: 'job-1',
  fileName: 'shot.tsx',
  filePath: 'C:\\stored\\shot.tsx',
  compositionId: 'shot',
  outputPath: 'C:\\Users\\me\\Videos\\VidTSX\\outside\\shot-20261208.mp4',
  codec: 'h264',
  width: 640,
  height: 360,
  fps: 30,
  status: 'done',
  progress: 100,
  framesRendered: 30,
  totalFrames: 30,
  createdAt: 1,
  completedAt: 2,
  source: 'outside',
  callerName: 'claude-code',
  fileSize: 1234,
};

describe('T137: an MCP caller can reach the file it rendered', () => {
  it.fails('the MCP tools offer a download, or a finished job says where its file is', () => {
    const view = JSON.stringify(doorJob(done));
    const hasDownloadTool = (DOOR_TOOL_NAMES as readonly string[]).some((n) => /download|file/.test(n));
    const viewLeadsToFile = view.includes('/v1/renders/job-1/file') || view.includes(JSON.stringify(done.outputPath).slice(1, -1));
    expect(hasDownloadTool || viewLeadsToFile).toBe(true);
  });
});
