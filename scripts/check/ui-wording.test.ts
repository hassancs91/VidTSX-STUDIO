// The wording guard (UI_SPEC.md "Wording rules"): text users see may not gain
// banned words or em dashes, and the allowance for old ones only goes down.
import { describe, expect, it } from 'vitest';
import { compareToBaseline, readBaseline, scanApp, screenTexts, wordingHits } from './ui-wording.mjs';

const rules = (source: string, options?: { main?: boolean }) =>
  wordingHits('x.tsx', source, options).map((h: { rule: string }) => h.rule);

describe('the wording scan', () => {
  it('finds banned words in JSX text, attributes, object text and toasts', () => {
    expect(rules('const a = <p>Saved by ffmpeg</p>;')).toEqual(['tool name']);
    expect(rules('const a = <b title={on ? "The door is open" : "Off"} />;')).toEqual(['internal word']);
    expect(rules('const a = { label: `Wait — ${n} left` };')).toEqual(['em dash']);
    expect(rules('showToast("Edit PRESET.md first");')).toEqual(['file name']);
    expect(rules('const a = <p>{err ?? "sd-cli failed"}</p>;')).toEqual(['tool name']);
  });

  it('leaves plain text, comments, class names, logs and a lone dash alone', () => {
    const source = `
      // ffmpeg — the door
      log.error('ffmpeg failed', { path });
      const a = <p className="ffmpeg">All good<i>{value ?? '—'}</i></p>;`;
    expect(rules(source)).toEqual([]);
    expect(screenTexts('x.tsx', source).map((t: { text: string }) => t.text)).toEqual(['All good']);
  });

  it('skips descriptions in the main process: an AI model reads those', () => {
    expect(rules('const t = { description: "Runs ffmpeg" };', { main: true })).toEqual([]);
    expect(rules('const t = { error: "ffmpeg failed" };', { main: true })).toEqual(['tool name']);
  });

  it('reports a file over its allowance and one under it', () => {
    const hit = { line: 1, rule: 'em dash', text: 'a — b' };
    const { over, stale } = compareToBaseline({ 'a.tsx': [hit, hit], 'b.tsx': [hit] }, { 'a.tsx': 1, 'b.tsx': 2 });
    expect(over.map((o: { file: string }) => o.file)).toEqual(['a.tsx']);
    expect(stale.map((s: { file: string }) => s.file)).toEqual(['b.tsx']);
  });
});

describe('the app', () => {
  const { over, stale } = compareToBaseline(scanApp(), readBaseline());

  it('has no new banned wording', () => {
    const report = over.map((o: { file: string; allowed: number; hits: { line: number; rule: string; text: string }[] }) =>
      [`${o.file} (${o.allowed} allowed)`, ...o.hits.map((h) => `  line ${h.line} [${h.rule}] ${h.text}`)].join('\n'));
    expect(report, 'See "Wording rules" in UI_SPEC.md').toEqual([]);
  });

  it('keeps the baseline as low as the code', () => {
    expect(stale, 'Run: node scripts/check/ui-wording.mjs --update').toEqual([]);
  });
});
