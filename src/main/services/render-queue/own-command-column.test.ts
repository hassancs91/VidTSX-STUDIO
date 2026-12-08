import { describe, expect, it } from 'vitest';
import { parseOwnCommand } from './own-command-column';

describe('parseOwnCommand', () => {
  it('reads a stored command back', () => {
    const spec = { folder: 'C:/p', program: 'node', args: ['r.mjs', '&&'], output: 'C:/p/o.mp4' };
    expect(parseOwnCommand(JSON.stringify(spec))).toEqual(spec);
    expect(parseOwnCommand(JSON.stringify({ folder: 'C:/p', program: 'node', args: [] }))).toEqual({ folder: 'C:/p', program: 'node', args: [] });
  });

  it('reads a damaged value as no command, so nothing unexpected can run', () => {
    for (const raw of [null, '', '{', '[]', '{"folder":"C:/p","program":"node","args":[1]}', '{"folder":"C:/p","args":[]}', '{"folder":"C:/p","program":"n","args":[],"output":3}']) {
      expect(parseOwnCommand(raw)).toBeUndefined();
    }
  });
});
