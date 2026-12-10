import { describe, expect, it } from 'vitest';
import { chatDisplayText, externalLinkTarget } from './agent-chat-markdown';
import { hasNextStepMarker } from './agent-chat-format';

describe('chatDisplayText', () => {
  it('hides the trailing [next: …] marker', () => {
    const text = 'I proposed **3 cuts**.\n\n[next: add captions once the card is answered]';
    expect(hasNextStepMarker(text)).toBe(true);
    expect(chatDisplayText(text)).toBe('I proposed **3 cuts**.');
  });

  it('keeps a [next: …] that is not the last line', () => {
    const text = 'Use [next: x] as a marker.\nMore text.';
    expect(chatDisplayText(text)).toBe(text);
  });

  it('keeps Markdown lists and bold untouched', () => {
    const text = '**Plan**\n\n- one\n- two\n\n1. first\n2. second';
    expect(chatDisplayText(text)).toBe(text);
  });

  it('holds back a marker that is still streaming in', () => {
    expect(chatDisplayText('Done.\n\n[nex', true)).toBe('Done.');
    expect(chatDisplayText('Done.\n[next: add cap', true)).toBe('Done.');
    expect(chatDisplayText('Done.\n[', true)).toBe('Done.');
  });

  it('does not hold back ordinary brackets when not streaming', () => {
    expect(chatDisplayText('See [nex')).toBe('See [nex');
  });

  it('does not eat a closed Markdown link while streaming', () => {
    expect(chatDisplayText('Read [the docs](https://x.dev)', true)).toBe('Read [the docs](https://x.dev)');
  });
});

describe('externalLinkTarget', () => {
  it('allows http, https and mailto', () => {
    expect(externalLinkTarget('https://vidtsx.com/a')).toBe('https://vidtsx.com/a');
    expect(externalLinkTarget('http://example.com')).toBe('http://example.com/');
    expect(externalLinkTarget('mailto:a@b.c')).toBe('mailto:a@b.c');
  });

  it('refuses everything else', () => {
    expect(externalLinkTarget(undefined)).toBeNull();
    expect(externalLinkTarget('')).toBeNull();
    expect(externalLinkTarget('javascript:alert(1)')).toBeNull();
    expect(externalLinkTarget('file:///C:/x.txt')).toBeNull();
    expect(externalLinkTarget('relative/path')).toBeNull();
  });
});
