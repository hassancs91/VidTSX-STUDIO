import { describe, expect, it } from 'vitest';
import { displayCommandLine, quoteWindowsArg, splitCommandLine, windowsArgs } from './command-line';

const argv = (line: string) => {
  const r = splitCommandLine(line);
  if (!r.ok) throw new Error(r.error);
  return r.argv;
};

describe('splitCommandLine (no shell)', () => {
  it('splits on spaces and groups quoted words', () => {
    expect(argv('node scripts/render-all.mjs --scale=1 E01Short')).toEqual(['node', 'scripts/render-all.mjs', '--scale=1', 'E01Short']);
    expect(argv(`node "my script.mjs" 'two words' a"b c"d`)).toEqual(['node', 'my script.mjs', 'two words', 'ab cd']);
    expect(argv('node x.mjs ""')).toEqual(['node', 'x.mjs', '']);
  });

  it('keeps shell operators as plain text', () => {
    expect(argv('node x.mjs && del /q * | more ; `whoami` > out.txt %PATH% $HOME')).toEqual([
      'node', 'x.mjs', '&&', 'del', '/q', '*', '|', 'more', ';', '`whoami`', '>', 'out.txt', '%PATH%', '$HOME',
    ]);
  });

  it('keeps Windows backslashes', () => {
    expect(argv('C:\\tools\\node.exe C:\\p\\x.mjs')).toEqual(['C:\\tools\\node.exe', 'C:\\p\\x.mjs']);
  });

  it('refuses empty, unclosed quotes, line breaks and over-long lines', () => {
    expect(splitCommandLine('   ').ok).toBe(false);
    expect(splitCommandLine('node "x.mjs').ok).toBe(false);
    expect(splitCommandLine('node x.mjs\nnode y.mjs').ok).toBe(false);
    expect(splitCommandLine(`node ${'a'.repeat(9000)}`).ok).toBe(false);
    expect(splitCommandLine('"" x').ok).toBe(false);
  });
});

describe('Windows quoting', () => {
  it('quotes only what needs it, with the C runtime rules for quotes and backslashes', () => {
    expect(quoteWindowsArg('plain')).toBe('plain');
    expect(quoteWindowsArg('two words')).toBe('"two words"');
    expect(quoteWindowsArg('')).toBe('""');
    expect(quoteWindowsArg('a"b')).toBe('"a\\"b"');
    expect(quoteWindowsArg('C:\\dir\\ x\\')).toBe('"C:\\dir\\ x\\\\"');
    expect(windowsArgs(['a b', '&&'])).toBe('"a b" &&');
  });

  it('shows a command as one line', () => {
    expect(displayCommandLine('node', ['x.mjs', 'two words'])).toBe('node x.mjs "two words"');
  });
});
