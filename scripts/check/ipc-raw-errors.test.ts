// Guard for plain-wording P2: no new raw `err.message` returned from `src/main/ipc`.
import { describe, expect, it } from 'vitest';
import { compareToBaseline, rawErrorHits, readBaseline, scanIpc } from './ipc-raw-errors.mjs';

describe('the IPC raw-error scan', () => {
  it('flags raw err.message returned from catch blocks or error helpers', () => {
    const badCatch = `
      export async function handleFoo() {
        try { return { success: true }; }
        catch (err) { return { success: false, error: err instanceof Error ? err.message : 'failed' }; }
      }`;
    const badHelper = `
      function errorMessage(err: unknown, fallback: string) {
        return err instanceof Error ? err.message : fallback;
      }`;
    const badCustomVar = `
      export async function handleBar() {
        try { return { success: true }; }
        catch (problem) { return { success: false, error: problem instanceof Error ? problem.message : 'failed' }; }
      }`;
    const badOr = `
      export async function handleBadOr(flag: boolean) {
        try { return { success: true }; }
        catch (err) {
          if (err instanceof UserError || flag) return { success: false, error: (err as Error).message };
          return { success: false, error: 'fallback' };
        }
      }`;
    expect(rawErrorHits('a.ts', badCatch)).toHaveLength(1);
    expect(rawErrorHits('b.ts', badHelper)).toHaveLength(1);
    expect(rawErrorHits('c.ts', badCustomVar)).toHaveLength(1);
    expect(rawErrorHits('d.ts', badOr)).toHaveLength(1);
  });

  it('allows logging, UserError guards, failWith, and non-error .message fields', () => {
    const good = `
      export async function handleGood(data: { message: string }) {
        try {
          return { success: true, text: data.message };
        } catch (err) {
          log.error('boom', { raw: err instanceof Error ? err.message : String(err) });
          if (err instanceof ProjectChangedOutsideError) {
            return { success: false, error: err.message };
          }
          return { success: false, error: failWith(log, err, 'Could not do that.') };
        }
      }`;
    expect(rawErrorHits('good.ts', good)).toEqual([]);
  });

  it('reports a file over its allowance and one under it', () => {
    const hit = { line: 1, text: 'err.message' };
    const { over, stale } = compareToBaseline(
      { 'a.ts': [hit, hit], 'b.ts': [hit] },
      { 'a.ts': 1, 'b.ts': 2 },
    );
    expect(over.map((o: { file: string }) => o.file)).toEqual(['a.ts']);
    expect(stale.map((s: { file: string }) => s.file)).toEqual(['b.ts']);
  });
});

describe('src/main/ipc', () => {
  const byFile = scanIpc();
  const { over, stale } = compareToBaseline(byFile, readBaseline());

  it('has no raw err.message in converted P2 core IPC files', () => {
    const coreFiles = [
      'src/main/ipc/studio-handlers.ts',
      'src/main/ipc/studio-shot-handlers.ts',
      'src/main/ipc/studio-package-handlers.ts',
      'src/main/ipc/render-handlers.ts',
      'src/main/ipc/render-queue-handlers.ts',
      'src/main/ipc/render-queue-control-handlers.ts',
      'src/main/ipc/render-queue-limits-handlers.ts',
      'src/main/ipc/bundle-handlers.ts',
      'src/main/ipc/updater-handlers.ts',
    ];
    for (const file of coreFiles) {
      expect(byFile[file] ?? [], `${file} should use failWith()`).toEqual([]);
    }
  });

  it('has no new raw err.message in IPC handlers', () => {
    const report = over.map((o: { file: string; allowed: number; hits: { line: number; text: string }[] }) =>
      [`${o.file} (${o.allowed} allowed)`, ...o.hits.map((h) => `  line ${h.line} ${h.text}`)].join('\n'),
    );
    expect(report, 'Use failWith(log, err, fallback) from src/shared/errors').toEqual([]);
  });

  it('keeps the baseline as low as the code', () => {
    expect(stale, 'Run: node scripts/check/ipc-raw-errors.mjs --update').toEqual([]);
  });
});
