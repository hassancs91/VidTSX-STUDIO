import { describe, it, expect } from 'vitest';
import { agentNeedsFor } from './agent-needs';
import type { RegisteredTool, ToolCapabilities } from './tools/registry-core';
import type { AgentToolNeed } from './tools/types';

function tool(id: string, needs?: AgentToolNeed): RegisteredTool {
  return {
    id,
    description: id,
    schema: {},
    handler: async () => ({ content: [] }),
    ...(needs ? { needs } : {}),
  } as unknown as RegisteredTool;
}

const TOOLS = new Map<string, RegisteredTool>([
  ['write_document', tool('write_document')],
  ['generate_image', tool('generate_image', 'image-provider')],
  ['edit_image', tool('edit_image', 'image-provider')],
  ['generate_video', tool('generate_video', 'video-provider')],
  ['generate_audio', tool('generate_audio', 'audio-provider')],
]);
const lookup = (id: string) => TOOLS.get(id);

const NONE: ToolCapabilities = { imageProvider: false, videoProvider: false, audioProvider: false };

describe('agentNeedsFor', () => {
  it('lists each gated provider once, in manifest order, with its state', () => {
    const caps: ToolCapabilities = { ...NONE, imageProvider: true };
    expect(
      agentNeedsFor(['write_document', 'generate_video', 'generate_image', 'edit_image'], lookup, caps),
    ).toEqual([
      { need: 'video-provider', met: false },
      { need: 'image-provider', met: true },
    ]);
  });

  it('is empty for an agent whose tools need nothing', () => {
    expect(agentNeedsFor(['write_document'], lookup, NONE)).toEqual([]);
  });

  it('skips tool ids the registry does not know', () => {
    expect(agentNeedsFor(['no_such_tool', 'generate_audio'], lookup, NONE)).toEqual([
      { need: 'audio-provider', met: false },
    ]);
  });
});
